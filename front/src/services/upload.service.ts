import { env } from '@/config/env';
import { ApiError, getStoredToken } from './api';

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export function validateImageFile(file: File): string | null {
  if (!file.type.startsWith('image/')) {
    return `"${file.name}" rasm fayli emas. Faqat rasm (JPG, PNG, WebP) tanlang.`;
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return `"${file.name}" hajmi 5 MB dan oshmasligi kerak.`;
  }
  return null;
}

export function imageForm(files: File[], fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  for (const file of files) form.append('files', file);
  return form;
}

export async function checkOrderPhoto(file: File) {
  const error = validateImageFile(file);
  if (error) throw new Error(error);
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const magic = String.fromCharCode(...bytes);
  const supported = (file.type === 'image/jpeg' && magic.startsWith('\xff\xd8\xff')) ||
    (file.type === 'image/png' && magic.startsWith('\x89PNG\r\n\x1a\n')) ||
    (file.type === 'image/webp' && magic.startsWith('RIFF') && magic.slice(8) === 'WEBP');
  if (!supported) throw new Error('JPG, PNG yoki WebP formatidagi rasmni tanlang.');
  const preview = new Image();
  preview.src = URL.createObjectURL(file);
  try {
    await preview.decode();
    if (preview.naturalWidth * preview.naturalHeight > 50_000_000) throw new Error();
  } catch {
    throw new Error('Rasmni o‘qib bo‘lmadi. Boshqa rasm tanlang.');
  } finally {
    URL.revokeObjectURL(preview.src);
  }
}

export async function uploadImagesFormData(
  files: File[],
  folder: 'avatars' | 'portfolio' = 'portfolio',
): Promise<string[]> {
  if (files.length === 0) return [];

  const formData = imageForm(files, { folder });

  const headers = new Headers();
  const token = getStoredToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${env.apiUrl}/uploads`, {
      method: 'POST',
      headers,
      body: formData,
    });
  } catch {
    throw new ApiError(
      'Rasm yuklash serveri bilan bog‘lanib bo‘lmadi.',
      0,
      'UPLOAD_NETWORK_ERROR',
    );
  }

  if (response.status === 404) {
    throw new ApiError(
      'Rasm yuklash endpointi (/api/uploads) hali backendga ulanmagan.',
      404,
      'UPLOAD_ENDPOINT_NOT_READY',
    );
  }

  if (!response.ok) {
    let message = 'Rasmlarni yuklashda xatolik yuz berdi.';
    let code = 'UPLOAD_FAILED';
    try {
      const errorJson = (await response.json()) as { error?: { code?: string; message?: string } };
      if (errorJson.error?.message) message = errorJson.error.message;
      if (errorJson.error?.code) code = errorJson.error.code;
    } catch {
      // ignore non-JSON error bodies
    }
    throw new ApiError(message, response.status, code);
  }

  const data = (await response.json()) as { data?: { urls?: string[] } };
  const urls = data.data?.urls ?? [];
  if (urls.length === 0) {
    throw new ApiError('Serverdan rasm havolasi qaytmadi.', 500, 'EMPTY_UPLOAD_RESPONSE');
  }
  return urls;
}
