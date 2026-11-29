'use client';

import { createContext, useContext } from 'react';
import type { Dictionary } from '@/lib/i18n/get-dictionary';
import type { Locale } from '@/lib/i18n/config';

interface Ctx {
  dict: Dictionary;
  locale: Locale;
}
const DictionaryContext = createContext<Ctx | null>(null);

export function DictionaryProvider({ dict, locale, children }: Ctx & { children: React.ReactNode }) {
  return <DictionaryContext.Provider value={{ dict, locale }}>{children}</DictionaryContext.Provider>;
}

export function useDict(): Dictionary {
  const ctx = useContext(DictionaryContext);
  if (!ctx) throw new Error('useDict must be used inside DictionaryProvider');
  return ctx.dict;
}

export function useLocale(): Locale {
  const ctx = useContext(DictionaryContext);
  if (!ctx) throw new Error('useLocale must be used inside DictionaryProvider');
  return ctx.locale;
}
