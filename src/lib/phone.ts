/**
 * Lebanese phone number support.
 * Accepts: 03 123 456 · 71 123 456 · 01 234 567 · +961 3 123 456 · 00961 71 123 456 · 961 71123456
 * Also accepts other international numbers starting with "+" (for expatriate family members).
 * Always returns E.164 (e.g. +96171123456) or null.
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = raw.replace(/[\s\-().]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (s.startsWith('+')) {
    if (s.startsWith('+961')) {
      let rest = s.slice(4);
      if (rest.startsWith('0')) rest = rest.slice(1); // +961 03 … → +961 3 …
      return /^\d{7,8}$/.test(rest) ? '+961' + rest : null;
    }
    return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
  }
  if (s.startsWith('961')) return normalizePhone('+' + s);
  if (s.startsWith('0')) s = s.slice(1);
  // Lebanese national significant number: 7 or 8 digits (e.g. 3xxxxxx, 7xxxxxxx, 81xxxxxx, 1xxxxxx)
  return /^\d{7,8}$/.test(s) ? '+961' + s : null;
}

export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return '';
  if (e164.startsWith('+961')) {
    const n = e164.slice(4);
    return `+961 ${n.slice(0, n.length - 6)} ${n.slice(-6, -3)} ${n.slice(-3)}`;
  }
  return e164;
}
