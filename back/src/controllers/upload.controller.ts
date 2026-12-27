import { Request, Response } from 'express';
import { AppError } from '../utils/appError';

function resolveFolder(raw?: unknown): 'avatars' | 'portfolio' {
  return raw === 'avatars' ? 'avatars' : 'portfolio';
}

export function uploadImages(req: Request, res: Response): void {
  const files = req.files as Express.Multer.File[] | undefined;

  if (!files || files.length === 0) {
    throw AppError.badRequest('Kamida 1 ta rasm faylini yuboring.', undefined, 'NO_FILES_UPLOADED');
  }

  const folder = resolveFolder(req.body?.folder);
  const urls = files.map((file) => `/uploads/${folder}/${file.filename}`);

  res.status(201).json({
    success: true,
    message: 'Rasmlar muvaffaqiyatli yuklandi',
    data: { urls },
  });
}
