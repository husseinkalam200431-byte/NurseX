import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { PageHeader } from '@/components/common';
import { CaseRequestForm } from '@/components/forms/case-forms';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { getRefData } from '@/lib/refdata';
import { pageLocale } from '@/lib/page';
import { getDictionary } from '@/lib/i18n/get-dictionary';
import { href } from '@/lib/i18n/config';
import type { CaseValues } from '@/lib/validation';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDictionary(locale === 'ar' ? 'ar' : 'en').request.editTitle };
}

const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));

/** Owner edits a pending/open case. Only the owner can load it (RLS + explicit owner filter). */
export default async function EditCasePage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: rawLocale, id } = await params;
  const { locale, dict } = await pageLocale(Promise.resolve({ locale: rawLocale }));
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const session = await requireRole(locale, ['patient', 'agency']);
  const supabase = await createClient();

  const { data: c } = await supabase.from('nursing_cases').select('*').eq('id', id).eq('owner_id', session.userId).maybeSingle();
  if (!c) notFound();
  const { data: p } = await supabase.from('case_private_details').select('*').eq('case_id', id).maybeSingle();
  const ref = await getRefData(locale);
  const back = href(locale, `/dashboard/cases/${id}`);
  const locked = !['pending_review', 'open'].includes(c.status);

  const initial: CaseValues = {
    title: s(c.title), care_summary: s(c.care_summary), specialization_id: s(c.specialization_id),
    patient_age_group: s(c.patient_age_group) as CaseValues['patient_age_group'], patient_gender: s(c.patient_gender) as CaseValues['patient_gender'],
    governorate_id: s(c.governorate_id), city_id: s(c.city_id), start_date: s(c.start_date), duration_days: s(c.duration_days),
    shift: s(c.shift) as CaseValues['shift'], hours_per_day: s(c.hours_per_day), budget_min_usd: s(c.budget_min_usd), budget_max_usd: s(c.budget_max_usd),
    price_unit: s(c.price_unit) as CaseValues['price_unit'], preferred_gender: s(c.preferred_gender) as CaseValues['preferred_gender'],
    patient_name: s(p?.patient_name), patient_age: s(p?.patient_age), condition: s(p?.condition), care_needs: s(p?.care_needs),
    medical_notes: s(p?.medical_notes), address: s(p?.address), contact_phone: s(p?.contact_phone),
  };

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={dict.request.editTitle} subtitle={dict.request.editSubtitle} />
      {locked ? (
        <div className="space-y-4">
          <Alert tone="warning">{dict.request.editLocked}</Alert>
          <Link href={back} className={buttonVariants({ variant: 'outline' })}>{dict.common.back}</Link>
        </div>
      ) : (
        <CaseRequestForm governorates={ref.governorates} cities={ref.cities} specializations={ref.specializations} caseId={id} initial={initial} />
      )}
    </div>
  );
}
