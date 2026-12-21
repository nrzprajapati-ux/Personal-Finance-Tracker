#!/usr/bin/env node
/**
 * A private MySQL server for this project, stored in database/local-mysql-data
 * (git-ignored). It uses the MySQL 8 binaries already installed on the machine
 * but never touches the system MySQL service or its data.
 *
 *   npm run db:start   # starts it; the first time it also initialises it, creates the
 *                      # app user, writes .env and loads the schema + demo data
 *   npm run db:stop    # shuts it down cleanly
 *   npm run db:status
 *
 * `start` is safe to run any number of times. It repairs common problems:
 *   - .env deleted or edited          -> DB_* settings restored from the credentials file
 *   - first setup interrupted         -> schema and demo data loaded again
 *   - MySQL killed / PC switched off  -> MySQL's own crash recovery runs on start
 *
 * Port: LOCAL_DB_PORT (default 3308), bound to 127.0.0.1 only.
 */
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
// The folder name must not start with a dot: InnoDB then fails to reopen its undo tablespaces.
const dataDir = path.join(root, 'database', 'local-mysql-data');
const logFile = path.join(root, 'database', 'local-mysql.log');
const credFile = path.join(root, 'database', 'local-mysql-credentials.json');
const envFile = path.join(root, '.env');
const DB_NAME = 'finance_tracker';
const cmd = process.argv[2] || 'start';

const fail = (msg) => { console.error(`\n✖ ${msg}\n`); process.exit(1); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function readEnv() {
  if (!fs.existsSync(envFile)) return {};
  return Object.fromEntries(fs.readFileSync(envFile, 'utf8').split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
}
const fileEnv = readEnv();
const port = Number(process.env.LOCAL_DB_PORT || fileEnv.LOCAL_DB_PORT || 3308);
const mysqlBinDir = process.env.MYSQL_BIN || fileEnv.MYSQL_BIN;

function findBin(name) {
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  const dirs = [mysqlBinDir, '/usr/local/mysql/bin', '/opt/homebrew/bin', '/usr/local/bin', '/usr/sbin', '/usr/bin'].filter(Boolean);
  if (process.platform === 'win32') {
    for (const base of ['C:/Program Files/MySQL', 'C:/Program Files (x86)/MySQL']) {
      if (!fs.existsSync(base)) continue;
      const versions = fs.readdirSync(base).filter((d) => /^MySQL Server/i.test(d)).sort().reverse(); // newest first
      dirs.push(...versions.map((v) => path.join(base, v, 'bin')));
    }
  }
  for (const d of dirs) { const p = path.join(d, exe); if (fs.existsSync(p)) return p; }
  const which = spawnSync(process.platform === 'win32' ? 'where' : 'which', [exe], { encoding: 'utf8' });
  const hit = which.stdout?.split(/\r?\n/).find(Boolean);
  if (hit) return hit.trim();
  return fail(`Could not find ${exe}. Install MySQL 8 (https://dev.mysql.com/downloads/installer/) or set MYSQL_BIN in .env to its bin folder.`);
}

const isUp = () => new Promise((resolve) => {
  const s = net.connect({ host: '127.0.0.1', port }, () => { s.end(); resolve(true); });
  s.on('error', () => resolve(false));
  s.setTimeout(1500, () => { s.destroy(); resolve(false); });
});

// ------------------------------------------------------------------ .env handling
/** Sets the given keys in .env, keeping every other line. Creates .env from .env.example if missing. */
function updateEnv(values) {
  const base = fs.existsSync(envFile)
    ? fs.readFileSync(envFile, 'utf8')
    : fs.readFileSync(path.join(root, '.env.example'), 'utf8')
      .replace(/^# Copy to \.env.*\r?\n# The server.*\r?\n/m, '# Created by npm run db:start. Never commit this file.\n');
  const seen = new Set();
  const out = base.split(/\r?\n/).map((line) => {
    const m = line.match(/^([A-Z_]+)=/);
    if (m && m[1] in values) { seen.add(m[1]); return `${m[1]}=${values[m[1]]}`; }
    return line;
  });
  const missing = Object.keys(values).filter((k) => !seen.has(k));
  if (missing.length) {
    while (out.length && out[out.length - 1] === '') out.pop();
    out.push('', '# Project-local MySQL (npm run db:start / db:stop)', ...missing.map((k) => `${k}=${values[k]}`));
  }
  fs.writeFileSync(envFile, `${out.join('\n').replace(/\n+$/, '')}\n`);
}

function ensureEnv(cred) {
  const env = readEnv();
  const existed = fs.existsSync(envFile);
  const wanted = {
    DB_HOST: '127.0.0.1', DB_PORT: String(port), DB_USER: cred.user, DB_PASSWORD: cred.password, DB_NAME,
    LOCAL_DB_ROOT_PASSWORD: cred.rootPassword,
  };
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || env.JWT_SECRET.startsWith('replace-')) {
    wanted.JWT_SECRET = crypto.randomBytes(48).toString('hex');
  }
  const changed = Object.keys(wanted).filter((k) => env[k] !== wanted[k]);
  if (!changed.length) return;
  updateEnv(wanted);
  console.log(existed ? `Fixed .env (${changed.join(', ')}).` : 'Created .env.');
}

// ------------------------------------------------------------------ server process
// The app user authenticates with mysql_native_password: the Node driver cannot complete
// MySQL 8's caching_sha2_password handshake on a plain (non-TLS) connection.
// MySQL 8.4+ ships that plugin disabled, so enable it there.
function nativePasswordFlag() {
  const v = spawnSync(findBin('mysqld'), ['--version'], { encoding: 'utf8' }).stdout ?? '';
  const [, major, minor] = (v.match(/Ver (\d+)\.(\d+)/) ?? []).map(Number);
  return major > 8 || (major === 8 && minor >= 4) ? ['--mysql-native-password=ON'] : [];
}

function lastLogLines(n = 12) {
  if (!fs.existsSync(logFile)) return '(no log)';
  return fs.readFileSync(logFile, 'utf8').trim().split(/\r?\n/).slice(-n).join('\n');
}

async function startServer() {
  if (await isUp()) return 'already';
  fs.appendFileSync(logFile, `\n---- starting ${new Date().toISOString()} ----\n`);
  // No --console: on Windows a background mysqld with --console opens its own console
  // window. MySQL writes straight to the log file instead, and runs with no window.
  const child = spawn(findBin('mysqld'), [
    '--no-defaults', `--datadir=${dataDir}`, `--port=${port}`, '--bind-address=127.0.0.1', '--mysqlx=OFF',
    '--character-set-server=utf8mb4', '--collation-server=utf8mb4_unicode_ci', `--log-error=${logFile}`,
    '--log-error-verbosity=2', ...nativePasswordFlag(),
  ], { detached: true, stdio: 'ignore', windowsHide: true });
  let exited = false;
  child.on('exit', () => { exited = true; });
  child.unref();
  // Up to 90 s: after a crash or power cut MySQL runs crash recovery first.
  for (let i = 0; i < 180; i++) {
    if (await isUp()) return 'started';
    if (exited) break;
    await sleep(500);
  }
  return fail(`MySQL did not start. Last lines of database/local-mysql.log:\n\n${lastLogLines()}\n\nIf port ${port} is used by another program, add LOCAL_DB_PORT=3309 to .env and run again.`);
}

function mysqlExec(sql, password) {
  const r = spawnSync(findBin('mysql'), ['--no-defaults', '-h127.0.0.1', `-P${port}`, '-uroot', ...(password ? [`-p${password}`] : []), '-e', sql], { encoding: 'utf8' });
  return { ok: r.status === 0, error: (r.stderr || '').split(/\r?\n/).filter((l) => !/Using a password/.test(l)).join('\n').trim() };
}

// ------------------------------------------------------------------ first-time setup
async function initialise() {
  console.log('First run: creating the project database in database/local-mysql-data …');
  fs.rmSync(dataDir, { recursive: true, force: true });
  fs.mkdirSync(dataDir, { recursive: true });
  const r = spawnSync(findBin('mysqld'), ['--no-defaults', '--initialize-insecure', `--datadir=${dataDir}`], { encoding: 'utf8' });
  if (r.status !== 0) {
    fs.rmSync(dataDir, { recursive: true, force: true });
    fail(`MySQL could not initialise the data folder:\n${r.stderr || r.stdout}`);
  }
  await startServer();
  const cred = {
    user: 'finance_app',
    password: crypto.randomBytes(18).toString('base64url'),
    rootPassword: crypto.randomBytes(18).toString('base64url'),
  };
  const res = mysqlExec(`ALTER USER 'root'@'localhost' IDENTIFIED BY '${cred.rootPassword}';
    CREATE USER 'finance_app'@'localhost' IDENTIFIED WITH mysql_native_password BY '${cred.password}';
    CREATE USER 'finance_app'@'127.0.0.1' IDENTIFIED WITH mysql_native_password BY '${cred.password}';
    GRANT ALL PRIVILEGES ON ${DB_NAME}.* TO 'finance_app'@'localhost';
    GRANT ALL PRIVILEGES ON ${DB_NAME}.* TO 'finance_app'@'127.0.0.1';`);
  if (!res.ok) fail(`Could not create the database user:\n${res.error}`);
  fs.writeFileSync(credFile, `${JSON.stringify(cred, null, 2)}\n`);
  console.log('Created MySQL user finance_app.');
  return cred;
}

/** Loads schema + seed if the app tables are missing (e.g. the first setup was interrupted). */
async function ensureSchema(cred) {
  const { default: mysql } = await import('mysql2/promise');
  let conn;
  let lastErr;
  for (let i = 0; i < 20 && !conn; i++) {
    try {
      conn = await mysql.createConnection({ host: '127.0.0.1', port, user: cred.user, password: cred.password });
    } catch (err) {
      lastErr = err;
      if (err.code === 'ER_ACCESS_DENIED_ERROR') {
        fail(`Port ${port} answers but rejects the project's login. Another MySQL server may be using port ${port}: add LOCAL_DB_PORT=3309 to .env, or stop that server.`);
      }
      await sleep(500);
    }
  }
  if (!conn) fail(`Could not connect to MySQL on port ${port}: ${lastErr?.code || lastErr?.message}`);
  const [rows] = await conn.query(
    "SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ? AND table_name IN ('users', 'transactions', 'loans')", [DB_NAME]);
  await conn.end();
  if (Number(rows[0].n) === 3) return;
  console.log('Loading the schema and demo data …');
  const setup = spawnSync(process.execPath, [path.join(here, 'setup.js'), '--force'], { stdio: 'inherit', cwd: path.resolve(here, '..') });
  if (setup.status !== 0) fail('Loading the schema failed (see above). Run the command again to retry.');
}

// ------------------------------------------------------------------ commands
async function start() {
  const initialised = fs.existsSync(path.join(dataDir, 'mysql.ibd'));
  let cred;
  if (initialised && fs.existsSync(credFile)) {
    cred = JSON.parse(fs.readFileSync(credFile, 'utf8'));
  } else if (initialised) {
    // Data exists but the credentials file is gone: recover them from .env.
    const env = readEnv();
    if (env.DB_USER === 'finance_app' && env.DB_PASSWORD && env.LOCAL_DB_ROOT_PASSWORD) {
      cred = { user: 'finance_app', password: env.DB_PASSWORD, rootPassword: env.LOCAL_DB_ROOT_PASSWORD };
      fs.writeFileSync(credFile, `${JSON.stringify(cred, null, 2)}\n`);
    } else if (await isUp()) {
      fail('The project database is running but its passwords are lost (both .env and database/local-mysql-credentials.json).\n'
        + '  Restart the computer (this stops it), delete the folder database/local-mysql-data, then run npm run dev again for a fresh database.');
    } else {
      console.log('The project database\'s passwords are lost; creating a fresh database with demo data.');
      cred = await initialise();
    }
  } else {
    cred = await initialise();
  }
  const state = await startServer();
  ensureEnv(cred);
  await ensureSchema(cred);
  console.log(state === 'already' ? `Database ready (already running on port ${port}).` : `Database started on port ${port}.`);
}

async function stop() {
  if (!(await isUp())) { console.log('Database is not running.'); return; }
  const pw = fs.existsSync(credFile) ? JSON.parse(fs.readFileSync(credFile, 'utf8')).rootPassword : readEnv().LOCAL_DB_ROOT_PASSWORD;
  const r = spawnSync(findBin('mysqladmin'), ['--no-defaults', '-h127.0.0.1', `-P${port}`, '-uroot', ...(pw ? [`-p${pw}`] : []), 'shutdown'], { encoding: 'utf8' });
  if (r.status !== 0) fail(`Could not stop MySQL:\n${r.stderr}`);
  for (let i = 0; i < 40 && (await isUp()); i++) await sleep(250);
  console.log('Database stopped.');
}

if (cmd === 'start') await start();
else if (cmd === 'stop') await stop();
else if (cmd === 'status') console.log((await isUp()) ? `Running on 127.0.0.1:${port}` : 'Not running');
else fail('Usage: local-mysql.js start|stop|status');
