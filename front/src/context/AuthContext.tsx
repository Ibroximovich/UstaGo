import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  api, ApiError, clearStoredTokens, getStoredRefreshToken, getStoredToken,
  registerUnauthorizedHandler, setStoredRefreshToken, setStoredToken,
} from '@/services/api';
import { getTelegramData, telegramLaunch } from '@/services/telegram';
import type { AccountMode, AuthPayload, LoginRequest, RegisterRequest, User, UserRole } from '@/types';

type Entry = 'ready' | 'loading' | 'verify' | 'link' | 'blocked' | 'error';
interface AuthContextValue {
  user: User | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  entry: Entry;
  retry: () => void;
  link: (password: string, consent: boolean) => Promise<void>;
  switchMode: (mode: AccountMode) => Promise<User>;
  login: (payload: LoginRequest) => Promise<User>;
  register: (payload: RegisterRequest) => Promise<User>;
  logout: () => void;
  refreshMe: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [entry, setEntry] = useState<Entry>('loading');
  const [attempt, setAttempt] = useState(0);

  const accept = useCallback((data: AuthPayload) => {
    setStoredToken(data.accessToken);
    setStoredRefreshToken(data.refreshToken);
    setUser(data.user);
    setEntry('ready');
    return data.user;
  }, []);

  const logout = useCallback(() => {
    const refreshToken = getStoredRefreshToken();
    const accessToken = getStoredToken();
    clearStoredTokens();
    setUser(null);
    setEntry('ready');
    if (refreshToken || accessToken) {
      void api.post('/auth/logout', { refreshToken: refreshToken ?? undefined }, {
        skipAuth: true, keepalive: true,
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(code => {
      setUser(null);
      setEntry(code === 'ACCOUNT_DISABLED' ? 'blocked' : telegramLaunch ? 'error' : 'ready');
    });
    return () => registerUnauthorizedHandler(null);
  }, []);

  const refreshMe = useCallback(async (): Promise<User | null> => {
    if (!getStoredToken() && !getStoredRefreshToken()) return null;
    try {
      const response = await api.get<{ user: User }>('/auth/me');
      setUser(response.data.user);
      return response.data.user;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      if (!telegramLaunch) {
        await refreshMe();
        if (active) setEntry(previous => previous === 'loading' ? 'ready' : previous);
        return;
      }
      // A previous web or Telegram session must never override this launch's identity.
      clearStoredTokens();
      try {
        const initData = await getTelegramData();
        if (!active) return;
        const response = await api.post<AuthPayload>('/auth/telegram', { initData }, { skipAuth: true });
        if (active) accept(response.data);
      } catch (error) {
        if (!active) return;
        const code = error instanceof ApiError ? error.code : '';
        setEntry(code === 'TELEGRAM_USER_NOT_LINKED' ? 'verify' :
          code === 'TELEGRAM_LINK_REQUIRED' ? 'link' : code === 'ACCOUNT_DISABLED' ? 'blocked' : 'error');
      }
    }
    void bootstrap();
    return () => { active = false; };
  }, [accept, attempt, refreshMe]);

  const login = async (payload: LoginRequest) =>
    accept((await api.post<AuthPayload>('/auth/login', payload, { skipAuth: true })).data);
  const register = async (payload: RegisterRequest) =>
    accept((await api.post<AuthPayload>('/auth/register', payload, { skipAuth: true })).data);
  const link = async (password: string, consent: boolean) => {
    const initData = await getTelegramData();
    const result = await api.post<AuthPayload>('/auth/telegram/link',
      { initData, password, consent }, { skipAuth: true });
    accept(result.data);
  };
  const switchMode = async (mode: AccountMode) => {
    const result = await api.post<{ user: User }>('/auth/mode', { mode });
    setUser(result.data.user);
    return result.data.user;
  };
  const role = !user ? null : user.role === 'ADMIN' ? 'ADMIN' :
    user.preferredMode === 'MASTER' && user.masterProfile && user.masterProfile.verificationStatus !== 'BLOCKED'
      ? 'MASTER' : 'CLIENT';
  const retry = () => { setEntry('loading'); setAttempt(n => n + 1); };

  return <AuthContext.Provider value={{
    user, role, entry, retry, link, switchMode, isAuthenticated: !!user,
    isInitializing: entry === 'loading', login, register, logout, refreshMe,
  }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('AuthProvider topilmadi.');
  return ctx;
}
