import type { PreferredTime } from '@/types';

export function formatPriceUZS(amount: number): string {
  return `${new Intl.NumberFormat('uz-UZ').format(Math.round(amount))} so‘m`;
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('uz-UZ', {
      timeZone: 'Asia/Tashkent', day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export const preferredTimeLabels: Record<PreferredTime, string> = {
  NOW: 'Hozir (shoshilinch)',
  TODAY: 'Bugun',
  TOMORROW: 'Ertaga',
};
