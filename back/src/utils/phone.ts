/**
 * Normalizes a phone number by trimming whitespace and removing
 * common formatting characters while preserving a leading '+'.
 * Example: "+998 (90) 123-45-67" -> "+998901234567"
 */
export function normalizePhone(rawPhone: string): string {
  const cleaned = rawPhone.trim().replace(/[\s()-]/g, '');
  if (cleaned.startsWith('+')) {
    return `+${cleaned.slice(1).replace(/\D/g, '')}`;
  }
  const digits = cleaned.replace(/\D/g, '');
  return digits.startsWith('998') && digits.length === 12 ? `+${digits}` : `+${digits}`;
}
