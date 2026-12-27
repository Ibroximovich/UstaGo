import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  api,
  clearStoredTokens,
  getStoredRefreshToken,
  getStoredToken,
  registerUnauthorizedHandler,
  setStoredRefreshToken,
  setStoredToken,
} from '@/services/api';
import type { AuthPayload, LoginRequest, RegisterRequest, User, UserRole } from '@/types';

interface AuthContextValue {
  user: User | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  login: (payload: LoginRequest) => Promise<User>;
  register: (payload: RegisterRequest) => Promise<User>;
  logout: () => void;
  refreshMe: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function getTelegramInitData(): string | null {
  try {
    const raw = window.Telegram?.WebApp?.initData;
    return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(
    () => Boolean(getStoredToken() || getStoredRefreshToken() || getTelegramInitData()),
  );

  const logout = useCallback(() => {
    const refreshToken = getStoredRefreshToken();
    clearStoredTokens();
    setUser(null);

    if (refreshToken) {
      void api
        .post('/auth/logout', { refreshToken }, { skipAuth: true })
        .catch(() => {
          // best-effort server-side revocation
        });
    }
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setUser(null);
    });
    return () => {
      registerUnauthorizedHandler(null);
    };
  }, []);

  const refreshMe = useCallback(async (): Promise<User | null> => {
    const token = getStoredToken();
    const refreshToken = getStoredRefreshToken();
    if (!token && !refreshToken) {
      setUser(null);
      return null;
    }

    try {
      const response = await api.get<{ user: User }>('/auth/me', {
        suppressUnauthorizedEvent: true,
      });
      setUser(response.data.user);
      return response.data.user;
    } catch {
      clearStoredTokens();
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const hasTokens = Boolean(getStoredToken() || getStoredRefreshToken());

      if (hasTokens) {
        const restored = await refreshMe();
        if (restored) {
          if (active) setIsInitializing(false);
          return;
        }
      }

      // Telegram Mini App auto-login if initData is available
      const initData = getTelegramInitData();
      if (initData) {
        try {
          const response = await api.post<AuthPayload>(
            '/auth/telegram',
            { initData },
            { skipAuth: true },
          );
          if (active) {
            setStoredToken(response.data.accessToken);
            setStoredRefreshToken(response.data.refreshToken);
            setUser(response.data.user);
          }
        } catch {
          // User not linked or invalid initData -> stay guest cleanly
        }
      }

      if (active) setIsInitializing(false);
    }

    void bootstrap();

    return () => {
      active = false;
    };
  }, [refreshMe]);

  const login = useCallback(async (payload: LoginRequest): Promise<User> => {
    const response = await api.post<AuthPayload>('/auth/login', payload, {
      skipAuth: true,
    });
    setStoredToken(response.data.accessToken);
    setStoredRefreshToken(response.data.refreshToken);
    setUser(response.data.user);
    return response.data.user;
  }, []);

  const register = useCallback(async (payload: RegisterRequest): Promise<User> => {
    const response = await api.post<AuthPayload>('/auth/register', payload, {
      skipAuth: true,
    });
    setStoredToken(response.data.accessToken);
    setStoredRefreshToken(response.data.refreshToken);
    setUser(response.data.user);
    return response.data.user;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      role: user?.role ?? null,
      isAuthenticated: Boolean(user),
      isInitializing,
      login,
      register,
      logout,
      refreshMe,
    }),
    [user, isInitializing, login, register, logout, refreshMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
