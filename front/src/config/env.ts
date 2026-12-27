const apiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:4000/api').replace(/\/+$/, '');
const apiOrigin = apiUrl.replace(/\/api$/i, '');

export const env = {
  apiUrl,
  apiOrigin,
  isDev: import.meta.env.DEV,
} as const;

/**
 * Converts a backend relative media path (e.g. "/uploads/avatars/abc.jpg")
 * into a full URL based on VITE_API_URL origin. Leaves http(s):// and blob: intact.
 */
export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:')) {
    return url;
  }
  if (url.startsWith('/')) {
    return `${env.apiOrigin}${url}`;
  }
  return url;
}
