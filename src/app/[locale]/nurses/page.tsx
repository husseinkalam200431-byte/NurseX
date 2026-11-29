import type { Metadata } from 'next';
import Link from 'next/link';
import { SearchX } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select, Field } from '@/components/ui/form-controls';
import { EmptyState, PageHeader, isFeatured } from '@/components/common';
import { LocationSelect } from '@/components/location-select';
import { NurseCard, type NurseCardData } from '@/components/marketplace/cards';
import { createClient } from '@/lib/supabase/server';
import { getRefData, placeLabel } from '@/lib/refdata';
import { buildQuery, cleanKeyword, intParam } from '@/lib/search-params';
import { first, pageLocale, type SearchParams } from '@/lib/page';
import { fmt, getDictionary } from '@/lib/i18n/get-dictionary';
import { href } from '@/lib/i18n/config';

const PAGE_SIZE = 12;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDictionary(locale === 'ar' ? 'ar' : 'en').nurses.title };
}

export default async function NursesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, dict } = await pageLocale(params);
  const sp = await searchParams;
  const t = dict.nurses;

  const q = cleanKeyword(first(sp.q));
  const gov = intParam(first(sp.governorate_id));
  const city = intParam(first(sp.city_id));
  const spec = intParam(first(sp.specialization_id));
  const cat = intParam(first(sp.category_id));
  const gender = ['female', 'male'].includes(first(sp.gender)) ? first(sp.gender) : '';
  const minRating = Math.min(5, Number(first(sp.min_rating)) || 0);
  const maxRate = Number(first(sp.max_rate)) > 0 ? Number(first(sp.max_rate)) : null;
  const sort = ['rating', 'price_low', 'experience'].includes(first(sp.sort)) ? first(sp.sort) : 'rating';
  const page = Math.max(1, intParam(first(sp.page), 500) ?? 1);
  // Availability: only nurses who accept bookings and have no accepted booking overlapping the requested period
  const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
  const availFrom = isDate(first(sp.available_from)) ? first(sp.available_from) : '';
  const availTo = availFrom && isDate(first(sp.available_to)) && first(sp.available_to) >= availFrom ? first(sp.available_to) : '';
  const availShift = ['day', 'night', 'full_day', 'flexible'].includes(first(sp.shift)) ? first(sp.shift) : '';

  const supabase = await createClient();
  const ref = await getRefData(locale);
  const { data: catData } = await supabase.from('professional_categories').select('id, name_en, name_ar').eq('is_active', true).order('sort_order');
  const categories = ((catData ?? []) as any[]).map((c) => ({ id: c.id as number, name: (locale === 'ar' ? c.name_ar : c.name_en) as string }));
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));

  const columns = 'id, category_id, display_name, headline, avatar_url, rating_avg, rating_count, years_experience, hourly_rate_usd, shift_rate_usd, daily_rate_usd, featured_until, governorate_id, city_id, agency_id';
  let query = supabase
    .from('nurse_profiles')
    .select(spec ? `${columns}, nurse_specializations!inner(specialization_id)` : columns, { count: 'exact' })
    .eq('verification_status', 'verified')
    .eq('is_published', true);
  if (availFrom) {
    const { data: busy } = await supabase.rpc('unavailable_nurse_ids', { p_start: availFrom, p_end: availTo || availFrom, p_shift: availShift || 'flexible' });
    const busyIds = ((busy ?? []) as string[]).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    if (busyIds.length) query = query.not('id', 'in', `(${busyIds.join(',')})`);
  }
  if (spec) query = query.eq('nurse_specializations.specialization_id', spec);
  if (cat) query = query.eq('category_id', cat);
  if (gov) query = query.eq('governorate_id', gov);
  if (city) query = query.eq('city_id', city);
  if (gender) query = query.eq('gender', gender);
  if (minRating > 0) query = query.gte('rating_avg', minRating);
  if (maxRate) query = query.lte('daily_rate_usd', maxRate);
  if (q) query = query.or(`display_name.ilike.%${q}%,headline.ilike.%${q}%`);
  if (sort === 'price_low') query = query.order('daily_rate_usd', { ascending: true, nullsFirst: false });
  else if (sort === 'experience') query = query.order('years_experience', { ascending: false });
  else query = query.order('rating_avg', { ascending: false }).order('rating_count', { ascending: false });
  const from = (page - 1) * PAGE_SIZE;
  const { data, count } = await query.range(from, from + PAGE_SIZE - 1);
  const rows = (data ?? []) as any[];

  const ids = rows.map((r) => r.id as string);
  const agencyIds = Array.from(new Set(rows.map((r) => r.agency_id).filter(Boolean))) as string[];
  const [specRes, agencyRes] = await Promise.all([
    ids.length ? supabase.from('nurse_specializations').select('nurse_id, specialization_id').in('nurse_id', ids) : Promise.resolve({ data: [] as any[] }),
    agencyIds.length ? supabase.from('agency_profiles').select('id, agency_name').in('id', agencyIds) : Promise.resolve({ data: [] as any[] }),
  ]);
  const specsByNurse = new Map<string, string[]>();
  (specRes.data ?? []).forEach((s: any) => {
    const name = ref.specName.get(s.specialization_id);
    if (name) specsByNurse.set(s.nurse_id, [...(specsByNurse.get(s.nurse_id) ?? []), name]);
  });
  const agencyName = new Map<string, string>((agencyRes.data ?? []).map((a: any) => [a.id, a.agency_name]));

  const cards: NurseCardData[] = rows
    .map((r) => ({
      id: r.id, category: r.category_id ? categoryName.get(r.category_id) ?? null : null, display_name: r.display_name, headline: r.headline, avatar_url: r.avatar_url, rating_avg: Number(r.rating_avg), rating_count: r.rating_count,
      years_experience: r.years_experience, hourly_rate_usd: r.hourly_rate_usd, shift_rate_usd: r.shift_rate_usd, daily_rate_usd: r.daily_rate_usd, featured_until: r.featured_until,
      place: placeLabel(ref, r.governorate_id, r.city_id), specs: specsByNurse.get(r.id) ?? [], agencyName: r.agency_id ? agencyName.get(r.agency_id) : null,
    }))
    .sort((a, b) => Number(isFeatured(b.featured_until)) - Number(isFeatured(a.featured_until)));

  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const base: Record<string, string> = {
    q, governorate_id: gov ? String(gov) : '', city_id: city ? String(city) : '', specialization_id: spec ? String(spec) : '', category_id: cat ? String(cat) : '', gender,
    available_from: availFrom, available_to: availTo, shift: availShift,
    min_rating: minRating ? String(minRating) : '', max_rate: maxRate ? String(maxRate) : '', sort: sort === 'rating' ? '' : sort,
  };

  return (
    <div className="container py-10">
      <PageHeader title={t.title} subtitle={t.subtitle} />

      <Card className="mb-6 p-4 sm:p-5">
        <form method="get" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
            <Field label={t.keyword} htmlFor="q"><Input id="q" name="q" defaultValue={q} maxLength={60} /></Field>
            <Field label={t.specialty} htmlFor="specialization_id">
              <Select id="specialization_id" name="specialization_id" defaultValue={spec ?? ''}>
                <option value="">{t.allSpecialties}</option>
                {ref.specializations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label={t.sortBy} htmlFor="sort">
              <Select id="sort" name="sort" defaultValue={sort}>
                <option value="rating">{dict.enums.sort.rating}</option>
                <option value="price_low">{dict.enums.sort.price_low}</option>
                <option value="experience">{dict.enums.sort.experience}</option>
              </Select>
            </Field>
            <Field label={dict.prof.filterCategory} htmlFor="category_id">
              <Select id="category_id" name="category_id" defaultValue={cat ?? ''}>
                <option value="">{dict.prof.allCategories}</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
          </div>
          <LocationSelect governorates={ref.governorates} cities={ref.cities} defaultGov={gov ?? ''} defaultCity={city ?? ''} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t.gender} htmlFor="gender">
              <Select id="gender" name="gender" defaultValue={gender}>
                <option value="">{dict.common.any}</option>
                <option value="female">{dict.enums.gender.female}</option>
                <option value="male">{dict.enums.gender.male}</option>
              </Select>
            </Field>
            <Field label={t.minRating} htmlFor="min_rating">
              <Select id="min_rating" name="min_rating" defaultValue={minRating ? String(minRating) : ''}>
                <option value="">{t.anyRating}</option>
                {[3, 4, 4.5].map((r) => <option key={r} value={r}>{r}+ ★</option>)}
              </Select>
            </Field>
            <Field label={t.maxRate} htmlFor="max_rate"><Input id="max_rate" name="max_rate" type="number" min={1} step={1} dir="ltr" defaultValue={maxRate ?? ''} /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t.availableFrom} htmlFor="available_from"><Input id="available_from" name="available_from" type="date" dir="ltr" defaultValue={availFrom} /></Field>
            <Field label={t.availableTo} htmlFor="available_to"><Input id="available_to" name="available_to" type="date" dir="ltr" defaultValue={availTo} /></Field>
            <Field label={t.availableShift} htmlFor="shift">
              <Select id="shift" name="shift" defaultValue={availShift}>
                <option value="">{dict.common.any}</option>
                {Object.entries(dict.enums.shift).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{dict.common.search}</Button>
            <Link href={href(locale, '/nurses')} className={buttonVariants({ variant: 'ghost' })}>{dict.common.reset}</Link>
          </div>
        </form>
      </Card>

      <p className="mb-4 text-sm text-muted-foreground">{total === 1 ? dict.common.result : fmt(dict.common.results, { n: total })}</p>

      {cards.length === 0 ? (
        <EmptyState icon={<SearchX className="h-6 w-6" />} title={t.emptyTitle} text={t.emptyText} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((n) => <NurseCard key={n.id} n={n} dict={dict} locale={locale} />)}
        </div>
      )}

      {pages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-3" aria-label={dict.a11y.pagination}>
          {page > 1 && <Link className={buttonVariants({ variant: 'outline', size: 'sm' })} href={`${href(locale, '/nurses')}${buildQuery(base, { page: page > 2 ? String(page - 1) : null })}`}>{dict.common.previous}</Link>}
          <span className="text-sm text-muted-foreground">{fmt(dict.common.page, { n: page })} / {pages}</span>
          {page < pages && <Link className={buttonVariants({ variant: 'outline', size: 'sm' })} href={`${href(locale, '/nurses')}${buildQuery(base, { page: String(page + 1) })}`}>{dict.common.next}</Link>}
        </nav>
      )}
    </div>
  );
}
