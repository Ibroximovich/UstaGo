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

/**
 * Ready for multipart/form-data upload once the backend exposes POST /api/uploads
 * backed by Cloudinary or Supabase Storage.
 */
export async function uploadImagesFormData(
  files: File[],
  folder: 'avatars' | 'portfolio' = 'portfolio',
): Promise<string[]> {
  if (files.length === 0) return [];

  const formData = new FormData();
  formData.append('folder', folder);
  for (const file of files) {
    formData.append('files', file);
  }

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
