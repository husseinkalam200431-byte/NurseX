import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import type { Locale } from '@/lib/i18n/config';

export interface RefItem { id: number; name: string }
export interface RefCity extends RefItem { governorate_id: number }

/** Governorates, cities and specializations (public reference data), localised. */
export const getRefData = cache(async (locale: Locale) => {
  const supabase = await createClient();
  const [g, c, s] = await Promise.all([
    supabase.from('governorates').select('id, name_en, name_ar').eq('active', true).order('id'),
    supabase.from('cities').select('id, governorate_id, name_en, name_ar').eq('active', true).order('name_en'),
    supabase.from('specializations').select('id, name_en, name_ar').eq('active', true).order('name_en'),
  ]);
  const n = (r: { name_en: string; name_ar: string }) => (locale === 'ar' ? r.name_ar : r.name_en);
  const governorates: RefItem[] = (g.data ?? []).map((r) => ({ id: r.id, name: n(r) }));
  const cities: RefCity[] = (c.data ?? [])
    .map((r) => ({ id: r.id, governorate_id: r.governorate_id, name: n(r) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const specializations: RefItem[] = (s.data ?? []).map((r) => ({ id: r.id, name: n(r) })).sort((a, b) => a.name.localeCompare(b.name, locale));
  const byId = (items: RefItem[]) => new Map(items.map((i) => [i.id, i.name]));
  return {
    governorates, cities, specializations,
    govName: byId(governorates), cityName: byId(cities), specName: byId(specializations),
  };
});

export function placeLabel(
  ref: { govName: Map<number, string>; cityName: Map<number, string> },
  govId?: number | null, cityId?: number | null,
): string {
  return [cityId ? ref.cityName.get(cityId) : null, govId ? ref.govName.get(govId) : null].filter(Boolean).join(', ');
}
