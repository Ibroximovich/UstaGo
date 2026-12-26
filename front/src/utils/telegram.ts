export interface TelegramWebApp {
  initData?: string;
  ready?: () => void;
  expand?: () => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

export function getTelegramInitData(): string | null {
  const initData = getTelegramWebApp()?.initData?.trim();
  return initData || null;
}

export function isTelegramMiniApp(): boolean {
  return getTelegramInitData() !== null;
}

export function initializeTelegramWebApp(): void {
  const webApp = getTelegramWebApp();
  webApp?.ready?.();
  webApp?.expand?.();
}
