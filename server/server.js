import app from './app.js';
import { env } from './config/env.js';
import { pool, pingDatabase } from './config/db.js';
import { checkEmailService } from './services/email.service.js';
import { startScheduler } from './services/scheduler.service.js';

// Connect to MySQL, retrying every 5 s if it is not up yet (e.g. still starting),
// then start the scheduler once.
async function connectDatabase(attempt = 1) {
  try {
    const db = await pingDatabase();
    console.log(`MySQL connected: ${db.db} (${db.version})`);
    startScheduler();
  } catch (err) {
    // Code and message: generic codes such as ER_UNKNOWN_ERROR (errno 1105) say nothing
    // on their own; the message carries the cause (e.g. "insecure transport are prohibited").
    if (attempt === 1) console.warn(`MySQL not reachable yet (${[err.code, err.message].filter(Boolean).join(': ')}). Retrying every 5 s; check DB_* in .env if this continues.`);
    setTimeout(() => connectDatabase(attempt + 1), 5000).unref();
  }
}

const server = app.listen(env.port, () => {
  console.log(`API listening on http://localhost:${env.port} (${env.nodeEnv})`);
  connectDatabase();
  checkEmailService()
    .then((verified) => console.log(`Email service ready (Brevo)${verified ? '' : '; send-only key, so MAIL_FROM could not be checked'}`))
    .catch((err) => console.warn(`Email will not be delivered (${err.message})`));
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${env.port} is already in use. Close the other program using it, or set PORT in .env to a free port.`);
  } else {
    console.error('Server error:', err);
  }
  process.exit(1);
});

function shutdown(signal) {
  console.log(`${signal} received, shutting down...`);
  server.close(async () => {
    await pool.end().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => console.error('Unhandled rejection:', reason));
