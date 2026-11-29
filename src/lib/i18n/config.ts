export const locales = ['en', 'ar'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'en';

export const localeMeta: Record<Locale, { label: string; dir: 'ltr' | 'rtl'; name: string }> = {
  en: { label: 'EN', dir: 'ltr', name: 'English' },
  ar: { label: 'ع', dir: 'rtl', name: 'العربية' },
};

export function isLocale(value: string | undefined | null): value is Locale {
  return !!value && (locales as readonly string[]).includes(value);
}

export function pickLocaleFromHeader(acceptLanguage: string | null): Locale {
  if (!acceptLanguage) return defaultLocale;
  const first = acceptLanguage.split(',')[0]?.trim().toLowerCase() ?? '';
  return first.startsWith('ar') ? 'ar' : 'en';
}

/** Prefix an internal path with the locale. `href('ar', '/nurses')` → `/ar/nurses` */
export function href(locale: Locale, path: string): string {
  if (path === '/' || path === '') return `/${locale}`;
  return `/${locale}${path.startsWith('/') ? path : `/${path}`}`;
}

export function localName(row: { name_en: string; name_ar: string } | null | undefined, locale: Locale): string {
  if (!row) return '';
  return locale === 'ar' ? row.name_ar : row.name_en;
}
