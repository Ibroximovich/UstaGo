import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  api,
  ApiError,
  getStoredToken,
  registerUnauthorizedHandler,
  setStoredToken,
} from '@/services/api';
import { useToast } from '@/context/ToastContext';
import {
  getTelegramInitData,
  initializeTelegramWebApp,
  isTelegramMiniApp,
} from '@/utils/telegram';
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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(
    () => Boolean(getStoredToken()) || isTelegramMiniApp(),
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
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
    if (!token) {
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
      setStoredToken(null);
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      initializeTelegramWebApp();
      const token = getStoredToken();

      if (!token) {
        const initData = getTelegramInitData();
        if (!initData) {
          if (active) setIsInitializing(false);
          return;
        }

        try {
          const response = await api.post<AuthPayload>(
            '/auth/telegram',
            { initData },
            { skipAuth: true },
          );
          if (!active) return;
          setStoredToken(response.data.accessToken);
          setUser(response.data.user);
        } catch (error) {
          if (active) {
            toast.error(
              error instanceof ApiError
                ? error.message
                : 'Telegram orqali tizimga kirishda xatolik.',
            );
          }
        } finally {
          if (active) setIsInitializing(false);
        }
        return;
      }

      await refreshMe();
      if (active) setIsInitializing(false);
    }

    void bootstrap();

    return () => {
      active = false;
    };
  }, [refreshMe, toast]);

  const login = useCallback(async (payload: LoginRequest): Promise<User> => {
    const response = await api.post<AuthPayload>('/auth/login', payload, {
      skipAuth: true,
    });
    setStoredToken(response.data.accessToken);
    setUser(response.data.user);
    return response.data.user;
  }, []);

  const register = useCallback(async (payload: RegisterRequest): Promise<User> => {
    const response = await api.post<AuthPayload>('/auth/register', payload, {
      skipAuth: true,
    });
    setStoredToken(response.data.accessToken);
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
