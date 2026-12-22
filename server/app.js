import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import apiRoutes from './routes/index.js';
import { apiLimiter } from './middleware/rateLimiters.js';
import { originCheck } from './middleware/auth.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

const app = express();

app.disable('x-powered-by');
// Number of reverse proxies in front of the API, so req.ip (rate limits, audit log)
// is the real client. Local: 0–1. Render behind the Vercel /api proxy: 3 (Vercel,
// Cloudflare, Render's proxy); with fewer, req.ip is a Cloudflare edge address.
app.set('trust proxy', Number.parseInt(process.env.TRUST_PROXY ?? '1', 10) || 0);

app.use(helmet());
app.use(cors({
  origin: env.clientUrl.split(',').map((o) => o.trim()),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(cookieParser());

app.use('/api', apiLimiter, originCheck, apiRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
