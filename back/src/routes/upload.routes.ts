import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { env } from '../config/env';
import * as uploadController from '../controllers/upload.controller';
import { authMiddleware } from '../middlewares/auth.middleware';
import { AppError } from '../utils/appError';

const ALLOWED_FOLDERS = new Set(['avatars', 'portfolio']);

function ensureDirectory(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function resolveExtension(file: Express.Multer.File): string {
  const ext = path.extname(file.originalname).toLowerCase();
  if (['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'].includes(ext)) {
    return ext === '.jpeg' ? '.jpg' : ext;
  }
  if (file.mimetype === 'image/png') return '.png';
  if (file.mimetype === 'image/webp') return '.webp';
  if (file.mimetype === 'image/gif') return '.gif';
  if (file.mimetype === 'image/avif') return '.avif';
  return '.jpg';
}

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const rawFolder = typeof req.body?.folder === 'string' ? req.body.folder : 'portfolio';
    const folder = ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : 'portfolio';
    const targetDir = path.resolve(env.UPLOAD_DIR, folder);
    ensureDirectory(targetDir);
    cb(null, targetDir);
  },
  filename: (_req, file, cb) => {
    const ext = resolveExtension(file);
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: env.MAX_FILE_SIZE_MB * 1024 * 1024,
    files: 10,
  },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      cb(
        AppError.badRequest(
          `Faqat rasm fayllari qabul qilinadi (image/*). Qabul qilingan: ${file.mimetype}`,
          undefined,
          'INVALID_FILE_TYPE',
        ),
      );
      return;
    }
    cb(null, true);
  },
});

// Order photos are authenticated multipart attachments, never written to /uploads.
export const orderUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    // Busboy raises LIMIT_FILE_SIZE when the configured byte count is reached.
    fileSize: Math.min(env.MAX_FILE_SIZE_MB, 5) * 1024 * 1024 + 1,
    files: 5, fields: 12, fieldSize: 8192,
  },
  fileFilter: (_req, file, cb) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(AppError.badRequest('JPG, PNG yoki WebP rasm tanlang.', undefined, 'INVALID_FILE_TYPE'));
      return;
    }
    cb(null, true);
  },
}).array('files', 5);

const router = Router();

router.post('/', authMiddleware, upload.array('files', 10), uploadController.uploadImages);

export default router;
