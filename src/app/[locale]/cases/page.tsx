import type { Metadata } from 'next';
import Link from 'next/link';
import { ClipboardX } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select, Field } from '@/components/ui/form-controls';
import { EmptyState, PageHeader, isFeatured } from '@/components/common';
import { LocationSelect } from '@/components/location-select';
import { CaseCard, type CaseCardData } from '@/components/marketplace/cards';
import { createClient } from '@/lib/supabase/server';
import { getRefData, placeLabel } from '@/lib/refdata';
import { buildQuery, cleanKeyword, intParam } from '@/lib/search-params';
import { first, pageLocale, type SearchParams } from '@/lib/page';
import { fmt, getDictionary } from '@/lib/i18n/get-dictionary';
import { href } from '@/lib/i18n/config';

const PAGE_SIZE = 12;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDictionary(locale === 'ar' ? 'ar' : 'en').cases.title };
}

export default async function CasesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, dict } = await pageLocale(params);
  const sp = await searchParams;
  const t = dict.cases;

  const q = cleanKeyword(first(sp.q));
  const gov = intParam(first(sp.governorate_id));
  const city = intParam(first(sp.city_id));
  const spec = intParam(first(sp.specialization_id));
  const shift = ['day', 'night', 'full_day', 'flexible'].includes(first(sp.shift)) ? first(sp.shift) : '';
  const page = Math.max(1, intParam(first(sp.page), 500) ?? 1);

  const supabase = await createClient();
  const ref = await getRefData(locale);

  // `open_cases` is a public-safe view: no owner, no patient identity, no address, no medical data.
  let query = supabase.from('open_cases').select('*', { count: 'exact' });
  if (gov) query = query.eq('governorate_id', gov);
  if (city) query = query.eq('city_id', city);
  if (spec) query = query.eq('specialization_id', spec);
  if (shift) query = query.eq('shift', shift);
  if (q) query = query.or(`title.ilike.%${q}%,care_summary.ilike.%${q}%`);
  const from = (page - 1) * PAGE_SIZE;
  const { data, count } = await query.order('created_at', { ascending: false }).range(from, from + PAGE_SIZE - 1);

  const cards: CaseCardData[] = ((data ?? []) as any[])
    .map((r) => ({
      id: r.id, title: r.title, care_summary: r.care_summary, specialization: r.specialization_id ? ref.specName.get(r.specialization_id) : undefined,
      place: placeLabel(ref, r.governorate_id, r.city_id), start_date: r.start_date, duration_days: r.duration_days, shift: r.shift,
      budget_min_usd: r.budget_min_usd, budget_max_usd: r.budget_max_usd, price_unit: r.price_unit, created_at: r.created_at, featured_until: r.featured_until,
      owner_role: r.owner_role, agency_name: r.agency_name, agency_verified: r.agency_verified,
    }))
    .sort((a, b) => Number(isFeatured(b.featured_until)) - Number(isFeatured(a.featured_until)));

  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const base: Record<string, string> = { q, governorate_id: gov ? String(gov) : '', city_id: city ? String(city) : '', specialization_id: spec ? String(spec) : '', shift };

  return (
    <div className="container py-10">
      <PageHeader title={t.title} subtitle={t.subtitle} actions={<Link href={href(locale, '/cases/new')} className={buttonVariants()}>{dict.nav.postCase}</Link>} />

      <Card className="mb-6 p-4 sm:p-5">
        <form method="get" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <Field label={t.keyword} htmlFor="q"><Input id="q" name="q" defaultValue={q} maxLength={60} /></Field>
            <Field label={t.specialty} htmlFor="specialization_id">
              <Select id="specialization_id" name="specialization_id" defaultValue={spec ?? ''}><option value="">{dict.nurses.allSpecialties}</option>{ref.specializations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
            </Field>
            <Field label={t.shift} htmlFor="shift">
              <Select id="shift" name="shift" defaultValue={shift}><option value="">{t.allShifts}</option>{Object.entries(dict.enums.shift).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
            </Field>
          </div>
          <LocationSelect governorates={ref.governorates} cities={ref.cities} defaultGov={gov ?? ''} defaultCity={city ?? ''} />
          <div className="flex gap-2">
            <Button type="submit">{dict.common.search}</Button>
            <Link href={href(locale, '/cases')} className={buttonVariants({ variant: 'ghost' })}>{dict.common.reset}</Link>
          </div>
        </form>
      </Card>

      <p className="mb-4 text-sm text-muted-foreground">{total === 1 ? dict.common.result : fmt(dict.common.results, { n: total })}</p>
      {cards.length === 0 ? (
        <EmptyState icon={<ClipboardX className="h-6 w-6" />} title={t.emptyTitle} text={t.emptyText} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{cards.map((c) => <CaseCard key={c.id} c={c} dict={dict} locale={locale} />)}</div>
      )}

      {pages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-3" aria-label={dict.a11y.pagination}>
          {page > 1 && <Link className={buttonVariants({ variant: 'outline', size: 'sm' })} href={`${href(locale, '/cases')}${buildQuery(base, { page: page > 2 ? String(page - 1) : null })}`}>{dict.common.previous}</Link>}
          <span className="text-sm text-muted-foreground">{fmt(dict.common.page, { n: page })} / {pages}</span>
          {page < pages && <Link className={buttonVariants({ variant: 'outline', size: 'sm' })} href={`${href(locale, '/cases')}${buildQuery(base, { page: String(page + 1) })}`}>{dict.common.next}</Link>}
        </nav>
      )}
    </div>
  );
}
