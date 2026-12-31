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
      onEvent?: (name:string,handler:()=>void)=>void;
      offEvent?: (name:string,handler:()=>void)=>void;
      initData?: string;
      LocationManager?: {
        isInited: boolean;
        isLocationAvailable: boolean;
        init: (ready: () => void) => void;
        getLocation: (callback: (point: { latitude: number; longitude: number } | null) => void) => void;
      };
      ready?: () => void;
      expand?: () => void;
      openLink?: (url: string) => void;
      openTelegramLink?: (url: string) => void;
      close?: () => void;
    };
  };
}
