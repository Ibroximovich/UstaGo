/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_TELEGRAM_BOT_USERNAME?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  Telegram?: {
    WebApp?: {
      initData?: string;
      LocationManager?: {
        isInited: boolean;
        isLocationAvailable: boolean;
        init: (ready: () => void) => void;
        getLocation: (callback: (point: { latitude: number; longitude: number } | null) => void) => void;
      };
      ready?: () => void;
      expand?: () => void;
      openTelegramLink?: (url: string) => void;
      close?: () => void;
    };
  };
}
