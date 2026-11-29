import { en, type Dictionary } from './dictionaries/en';
import { ar } from './dictionaries/ar';
import type { Locale } from './config';

export type { Dictionary };

export function getDictionary(locale: Locale): Dictionary {
  return locale === 'ar' ? ar : en;
}

/** Replace {placeholders} in a dictionary string. */
export function fmt(template: string, vars: Record<string, string | number | null | undefined> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''));
}
