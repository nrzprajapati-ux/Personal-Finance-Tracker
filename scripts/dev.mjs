#!/usr/bin/env node
/**
 * One command for development:  npm run dev
 *
 *   1. checks Node.js and installs missing dependencies
 *   2. starts the project's own MySQL (sets it up on the very first run, repairs .env)
 *   3. frees the ports from an old copy of this app, or picks free ports if another program uses them
 *   4. runs the API (nodemon) and the website (Vite) side by side
 *   5. waits until both are ready, then opens the browser
 *   6. restarts the database automatically if it stops while you work
 *
 * Ctrl+C stops the API and the website. The database keeps running (it is cheap
 * and makes the next start instant); stop it with `npm run db:stop`.
 *
 * Options (in .env or the environment):
 *   USE_LOCAL_DB=false   use your own MySQL server from DB_* in .env instead
 *   OPEN_BROWSER=false   do not open the browser
 */
import { spawn, spawnSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
// Run npm through its own JS entry (set by `npm run`), so no shell is needed on any OS.
const npmCli = process.env.npm_execpath && /\.c?js$/.test(process.env.npm_execpath) ? process.env.npm_execpath : null;
const npmCmd = (args) => (npmCli
  ? [process.execPath, [npmCli, ...args], {}]
  : [isWin ? 'npm.cmd' : 'npm', args, { shell: isWin }]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = { cyan: '\x1b[36m', magenta: '\x1b[35m', yellow: '\x1b[33m', green: '\x1b[32m', red: '\x1b[31m', bold: '\x1b[1m', reset: '\x1b[0m' };
const say = (msg) => console.log(`${c.yellow}[dev]${c.reset} ${msg}`);
const die = (msg) => { console.error(`\n${c.red}✖ ${msg}${c.reset}\n`); process.exit(1); };

// ------------------------------------------------------------------ 1. Node + dependencies
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 18 || (major === 18 && minor < 18)) die(`Node.js 18.18 or newer is needed (you have ${process.version}). Install the LTS version from https://nodejs.org`);

function readEnvFile() {
  const f = path.join(root, '.env');
  if (!fs.existsSync(f)) return {};
  return Object.fromEntries(fs.readFileSync(f, 'utf8').split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
}
const setting = (key, fallback) => (process.env[key] ?? readEnvFile()[key] ?? fallback).toString().trim();

function missingDeps(dir) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, dir, 'package.json'), 'utf8'));
  const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  return names.filter((n) => !fs.existsSync(path.join(root, dir, 'node_modules', n, 'package.json')));
}
for (const dir of ['server', 'client']) {
  const missing = missingDeps(dir);
  if (missing.length) {
    say(`Installing ${dir} packages (${missing.length} missing) …`);
    const [bin, args, opts] = npmCmd(['install', '--no-audit', '--no-fund']);
    const r = spawnSync(bin, args, { ...opts, cwd: path.join(root, dir), stdio: 'inherit' });
    if (r.status !== 0) die(`npm install failed in ${dir}/. Check your internet connection and run npm run dev again.`);
  }
}

// ------------------------------------------------------------------ 2. database
const useLocalDb = setting('USE_LOCAL_DB', 'true') !== 'false';
const dbScript = path.join(root, 'server', 'database', 'local-mysql.js');
function startDb() {
  const r = spawnSync(process.execPath, [dbScript, 'start'], { cwd: path.join(root, 'server'), stdio: 'inherit' });
  return r.status === 0;
}
if (useLocalDb && !startDb()) die('The database did not start (see the message above).');

// ------------------------------------------------------------------ 3. ports
const portBusy = (port) => Promise.all(['127.0.0.1', '::1'].map((host) => new Promise((resolve) => {
  const s = net.connect({ host, port }, () => { s.end(); resolve(true); });
  s.on('error', () => resolve(false));
  s.setTimeout(1000, () => { s.destroy(); resolve(false); });
}))).then((r) => r.some(Boolean));

async function fetchText(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
    return await res.text();
  } catch { return ''; }
}

function pidsOnPort(port) {
  try {
    if (isWin) {
      const out = execSync(`netstat -ano -p tcp`, { encoding: 'utf8' });
      return [...new Set(out.split(/\r?\n/)
        .filter((l) => /LISTENING/.test(l) && new RegExp(`[:.]${port}\\s`).test(l))
        .map((l) => Number(l.trim().split(/\s+/).pop())).filter((p) => p > 0))];
    }
    return execSync(`lsof -ti tcp:${port} -sTCP:LISTEN`, { encoding: 'utf8' }).split(/\s+/).filter(Boolean).map(Number);
  } catch { return []; }
}
function killPid(pid) {
  try {
    if (isWin) execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); else process.kill(pid, 'SIGTERM');
  } catch { /* already gone */ }
}

/** Returns a usable port: frees it if an old copy of THIS app holds it, otherwise finds the next free one. */
async function choosePort(preferred, isOurs, label) {
  if (!(await portBusy(preferred))) return preferred;
  if (await isOurs(preferred)) {
    say(`Port ${preferred} is held by an earlier copy of this app's ${label}; closing it …`);
    for (const pid of pidsOnPort(preferred)) killPid(pid);
    for (let i = 0; i < 20 && (await portBusy(preferred)); i++) await sleep(250);
    if (!(await portBusy(preferred))) return preferred;
  }
  for (let p = preferred + 1; p < preferred + 50; p++) {
    if (!(await portBusy(p))) { say(`Port ${preferred} is used by another program, so the ${label} will use port ${p}.`); return p; }
  }
  return die(`No free port found near ${preferred} for the ${label}.`);
}

const apiPort = await choosePort(Number(setting('PORT', 5000)), async (p) =>
  (await fetchText(`http://127.0.0.1:${p}/api/health`)).includes('personal-finance-tracker-api'), 'API');
const webPort = await choosePort(5173, async (p) =>
  (await fetchText(`http://localhost:${p}/`)).includes('<title>Finance Tracker</title>'), 'website');
const webUrl = `http://localhost:${webPort}`;

// ------------------------------------------------------------------ 4. run API + website
const childEnv = {
  ...process.env,
  FORCE_COLOR: '1',
  PORT: String(apiPort),
  // The API only accepts writes from the website's own address; keep it in step with the chosen port.
  CLIENT_URL: [webUrl, `http://127.0.0.1:${webPort}`, setting('CLIENT_URL', '')].filter(Boolean).join(','),
  VITE_API_PROXY_TARGET: `http://localhost:${apiPort}`,
};

const children = [];
let closing = false;
function run(name, color, cwd, args) {
  const [bin, npmArgs, opts] = npmCmd(args);
  const child = spawn(bin, npmArgs, { ...opts, cwd: path.join(root, cwd), env: childEnv });
  const prefix = `${color}[${name}]${c.reset} `;
  const pipe = (stream, out) => {
    let buf = '';
    stream.on('data', (d) => {
      buf += d;
      const lines = buf.split(/\r?\n/); buf = lines.pop();
      for (const l of lines) out.write(prefix + l + '\n');
    });
  };
  pipe(child.stdout, process.stdout); pipe(child.stderr, process.stderr);
  child.on('exit', (code) => {
    if (closing) return;
    console.log(`${prefix}${c.red}stopped unexpectedly (exit ${code}). See the messages above.${c.reset}`);
    shutdown(code || 1);
  });
  children.push(child);
}

function shutdown(code = 0) {
  if (closing) return; closing = true;
  for (const ch of children) {
    if (ch.exitCode !== null) continue;
    if (isWin) spawnSync('taskkill', ['/pid', String(ch.pid), '/T', '/F'], { stdio: 'ignore' });
    else ch.kill('SIGTERM');
  }
  if (code === 0) say('Stopped. (The database is still running; `npm run db:stop` stops it.)');
  process.exit(code);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
process.on('SIGHUP', () => shutdown(0));

run('api', c.cyan, 'server', ['run', 'dev']);
run('web', c.magenta, 'client', ['run', 'dev', '--', '--port', String(webPort), '--strictPort']);

// ------------------------------------------------------------------ 5. wait until ready, open browser
(async () => {
  for (let i = 0; i < 120 && !closing; i++) {
    const health = await fetchText(`http://127.0.0.1:${apiPort}/api/health`);
    const page = await fetchText(`${webUrl}/`);
    if (health.includes('"connected"') && page.includes('<title>Finance Tracker</title>')) {
      console.log(`\n${c.green}${c.bold}  ✔ Ready!  Open ${webUrl}${c.reset}`);
      console.log('    Demo login:  demo@financetracker.test / Demo@12345');
      console.log('    Admin login: admin@financetracker.test / Admin@12345');
      console.log('    Press Ctrl+C to stop.\n');
      if (setting('OPEN_BROWSER', 'true') !== 'false') {
        try {
          if (isWin) spawn('cmd', ['/c', 'start', '""', webUrl], { stdio: 'ignore', detached: true, windowsHide: true }).unref();
          else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [webUrl], { stdio: 'ignore', detached: true }).unref();
        } catch { /* no browser available: the URL is printed above */ }
      }
      return;
    }
    await sleep(500);
  }
  if (!closing) say(`${c.red}Still not ready after 60 s. Look for red error lines above.${c.reset}`);
})();

// ------------------------------------------------------------------ 6. database watchdog
if (useLocalDb) {
  const dbPort = Number(setting('LOCAL_DB_PORT', 3308));
  let restarting = false;
  setInterval(async () => {
    if (closing || restarting || (await portBusy(dbPort))) return;
    restarting = true;
    say('The database stopped; starting it again …');
    const child = spawn(process.execPath, [dbScript, 'start'], { cwd: path.join(root, 'server'), stdio: 'inherit' });
    child.on('exit', () => { restarting = false; });
  }, 10_000).unref();
}
