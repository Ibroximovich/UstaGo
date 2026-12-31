import { AppError } from './appError';

export const hour = 3600000;
const local = (date: Date) => new Date(+date + 5 * hour).toISOString();
export const appointmentText = (date: Date) => {
  const iso = local(date);
  return iso.slice(8,10) + '.' + iso.slice(5,7) + '.' + iso.slice(0,4) + ', soat ' + iso.slice(11,16);
};

// Tashkent is UTC+5. Anchor tomorrow to publication, not the time a bid is submitted.
export function future(value?: string, preference?: string, anchor = new Date()) {
  const date = new Date(value ?? '');
  const day = new Date(+anchor + (preference === 'TOMORROW' ? 24 * hour : 0));
  if (!(+date > Date.now()) || date.getUTCSeconds() || date.getUTCMilliseconds() ||
      (preference && local(date).slice(0,10) !== local(day).slice(0,10))) {
    throw AppError.badRequest('Tanlangan kun uchun kelajakdagi aniq soatni kiriting.');
  }
  return date;
}
