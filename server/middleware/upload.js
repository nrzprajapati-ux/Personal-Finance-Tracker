/**
 * Receipt uploads (multer). Files get a random server-side name, so the
 * user-supplied filename never touches the filesystem. Only images and PDFs
 * up to 5 MB are accepted (the attachments table enforces the same limit).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

export const UPLOAD_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED = new Map([
  ['image/jpeg', '.jpg'], ['image/png', '.png'], ['image/webp', '.webp'], ['application/pdf', '.pdf'],
]);

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (_req, file, cb) => cb(null, `${crypto.randomBytes(16).toString('hex')}${ALLOWED.get(file.mimetype)}`),
});

const uploader = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED.has(file.mimetype)) cb(null, true);
    else cb(ApiError.badRequest('Only JPG, PNG, WebP or PDF files are allowed'));
  },
});

export function receiptUpload(req, res, next) {
  uploader.single('file')(req, res, (err) => {
    if (err?.code === 'LIMIT_FILE_SIZE') return next(ApiError.badRequest('File is larger than 5 MB'));
    if (err) return next(err instanceof ApiError ? err : ApiError.badRequest(err.message));
    next();
  });
}
