import { env } from '@/config/env';
import type { ApiErrorDetail, ApiErrorResponse, ApiSuccessResponse, AuthPayload } from '@/types';

const TOKEN_STORAGE_KEY = 'ustatop_access_token';
const REFRESH_TOKEN_STORAGE_KEY = 'ustatop_refresh_token';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];

  constructor(message: string, status: number, code: string, details?: ApiErrorDetail[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors in restricted contexts
  }
}

export function getStoredRefreshToken(): string | null {
  try {
    return window.localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredRefreshToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors in restricted contexts
  }
}

export function clearStoredTokens(): void {
  setStoredToken(null);
  setStoredRefreshToken(null);
}

type UnauthorizedHandler = (code: string) => void;
let onUnauthorizedHandler: UnauthorizedHandler | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorizedHandler = handler;
}

function normalizeErrorDetails(raw: unknown): ApiErrorDetail[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const items = raw
    .filter(
      (item): item is { path?: unknown; message?: unknown } =>
        typeof item === 'object' && item !== null,
    )
    .map((item) => ({
      path: typeof item.path === 'string' ? item.path : '',
      message: typeof item.message === 'string' ? item.message : 'Noto‘g‘ri qiymat',
    }));
  return items.length > 0 ? items : undefined;
}

// Single in-flight refresh promise prevents duplicate refresh calls on parallel 401s
let activeRefreshPromise: Promise<string | null> | null = null;

async function tryRefreshAccessToken(): Promise<string | null> {
  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) {
    return null;
  }

  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const response = await fetch(`${env.apiUrl}/auth/refresh`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken }),
      });

      if (!response.ok) {
        return null;
      }

      const json = (await response.json()) as ApiSuccessResponse<AuthPayload>;
      // A delayed refresh must not restore a logged-out or replaced session.
      if (getStoredRefreshToken() !== refreshToken) return null;
      setStoredToken(json.data.accessToken);
      setStoredRefreshToken(json.data.refreshToken);
      return json.data.accessToken;
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuth?: boolean;
  suppressUnauthorizedEvent?: boolean;
  _retriedAfterRefresh?: boolean;
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<ApiSuccessResponse<T>> {
  const {
    body,
    headers,
    skipAuth = false,
    suppressUnauthorizedEvent = false,
    _retriedAfterRefresh = false,
    ...rest
  } = options;

  const requestHeaders = new Headers(headers);
  if (!requestHeaders.has('Accept')) {
    requestHeaders.set('Accept', 'application/json');
  }
  if (body !== undefined && !(body instanceof FormData) && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  if (!skipAuth) {
    const token = getStoredToken();
    if (token) {
      requestHeaders.set('Authorization', `Bearer ${token}`);
    }
  }

  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${env.apiUrl}${normalizedEndpoint}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      headers: requestHeaders,
      body: body instanceof FormData ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      'Server bilan bog‘lanib bo‘lmadi. Internet yoki server holatini tekshiring.',
      0,
      'NETWORK_ERROR',
    );
  }

  // On 401, attempt a silent refresh once before clearing auth state
  const isAuthEndpoint =
    normalizedEndpoint.startsWith('/auth/login') ||
    normalizedEndpoint.startsWith('/auth/register') ||
    normalizedEndpoint.startsWith('/auth/refresh') ||
    normalizedEndpoint.startsWith('/auth/logout') ||
    normalizedEndpoint.startsWith('/auth/telegram');

  if (response.status === 401 && !skipAuth && !_retriedAfterRefresh && !isAuthEndpoint) {
    const newAccessToken = await tryRefreshAccessToken();
    if (newAccessToken) {
      return apiRequest<T>(endpoint, {
        ...options,
        _retriedAfterRefresh: true,
      });
    }
  }

  if (response.ok && requestHeaders.get('Accept') === 'image/webp') {
    if (response.headers.get('Content-Type') !== 'image/webp') {
      throw new ApiError('Rasmni yuklab bo‘lmadi.', response.status, 'INVALID_IMAGE');
    }
    return { success: true, data: await response.blob() as T };
  }

  let parsed: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errorPayload = parsed as Partial<ApiErrorResponse> | null;
    const code = errorPayload?.error?.code ?? `HTTP_${response.status}`;
    const details = normalizeErrorDetails(errorPayload?.error?.details);
    const message =
      errorPayload?.error?.message ??
      (response.status === 401
        ? 'Sessiya muddati tugagan. Iltimos, qaytadan kiring.'
        : 'So‘rovni bajarishda xatolik yuz berdi.');

    if ((response.status === 401 || code === 'ACCOUNT_DISABLED') && !skipAuth && !isAuthEndpoint) {
      clearStoredTokens();
      if (!suppressUnauthorizedEvent && onUnauthorizedHandler) {
        onUnauthorizedHandler(code);
      }
    }

    throw new ApiError(message, response.status, code, details);
  }

  return parsed as ApiSuccessResponse<T>;
}

export const api = {
  get: <T>(endpoint: string, options?: RequestOptions) =>
    apiRequest<T>(endpoint, { ...options, method: 'GET' }),
  post: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(endpoint, { ...options, method: 'POST', body }),
  patch: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(endpoint, { ...options, method: 'PATCH', body }),
  delete: <T>(endpoint: string, options?: RequestOptions) =>
    apiRequest<T>(endpoint, { ...options, method: 'DELETE' }),
};
