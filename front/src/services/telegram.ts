// Load the official SDK only in a Telegram launch. The server validates initData.
export const telegramLaunch = Boolean(window.Telegram?.WebApp?.initData ||
  /(?:^|[#&?])tgWebApp(?:Data|Version|Platform)=/.test(window.location.hash));
const username = import.meta.env.VITE_TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, '');
export const botUrl = username && /^[a-zA-Z0-9_]{5,32}$/.test(username)
  ? `https://t.me/${username}?start=verify` : null;

let loading: Promise<void> | undefined;
export async function getTelegramData(): Promise<string> {
  if (!window.Telegram?.WebApp) {
    loading ??= new Promise<void>((resolve, reject) => {
      const sdk = document.createElement('script');
      sdk.src = 'https://telegram.org/js/telegram-web-app.js?65';
      const timer = window.setTimeout(() => reject(new Error()), 12000);
      sdk.onload = () => { clearTimeout(timer); resolve(); };
      sdk.onerror = () => { clearTimeout(timer); reject(new Error()); };
      document.head.appendChild(sdk);
    }).finally(() => { loading = undefined; });
    await loading;
  }
  const app = window.Telegram?.WebApp;
  app?.ready?.();
  if (!app?.initData) throw new Error('Telegram ma’lumoti topilmadi.');
  return app.initData;
}
