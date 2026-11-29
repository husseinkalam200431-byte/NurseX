import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CalendarDays, Clock, Lock, MapPin, Moon, Sun, Wallet } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { InfoRow, isFeatured } from '@/components/common';
import { ApplyForm } from '@/components/forms/case-forms';
import { ReportForm } from '@/components/forms/small-forms';
import { budgetLabel } from '@/components/marketplace/cards';
import { createClient } from '@/lib/supabase/server';
import { getSession } from '@/lib/auth';
import { getRefData, placeLabel } from '@/lib/refdata';
import { formatDate } from '@/lib/utils';
import { fmt, getDictionary } from '@/lib/i18n/get-dictionary';
import { href, isLocale } from '@/lib/i18n/config';
import { pageLocale } from '@/lib/page';
import { formatPhone } from '@/lib/phone';

type Params = Promise<{ locale: string; id: string }>;
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale) || !isUuid(id)) return {};
  const supabase = await createClient();
  const { data } = await supabase.from('open_cases').select('title, care_summary').eq('id', id).maybeSingle();
  return data ? { title: data.title, description: String(data.care_summary).slice(0, 160) } : { title: getDictionary(locale).cases.title };
}

export default async function CaseDetailPage({ params }: { params: Params }) {
  const { locale: rawLocale, id } = await params;
  const { locale, dict } = await pageLocale(Promise.resolve({ locale: rawLocale }));
  if (!isUuid(id)) notFound();
  const t = dict.cases;

  const supabase = await createClient();
  const [session, ref] = await Promise.all([getSession(), getRefData(locale)]);

  let c: any = (await supabase.from('open_cases').select('*').eq('id', id).maybeSingle()).data;
  let status = 'open';
  let ownerId: string | null = null;
  if (!c && session) {
    // Not public (pending / assigned / completed): visible only to the owner, an admin or an applicant/assigned nurse
    // Owner/admin read the base table; applicant or assigned nurses read the safe view (no owner_id / admin_note)
    let { data } = await supabase.from('nursing_cases').select('*').eq('id', id).maybeSingle();
    if (!data) data = (await supabase.from('participant_cases').select('*').eq('id', id).maybeSingle()).data;
    if (data) { c = data; status = data.status; }
  }
  if (!c) notFound();
  if (session) ownerId = ((await supabase.from('nursing_cases').select('owner_id').eq('id', id).maybeSingle()).data as any)?.owner_id ?? null;

  const isOwner = !!session && ownerId === session.userId;
  const role = session?.profile.role;
  const privateRes = session ? await supabase.from('case_private_details').select('*').eq('case_id', id).maybeSingle() : { data: null };
  const priv = privateRes.data as any;

  // Nurses (or an agency's nurses) that could apply
  let applicants: { id: string; name: string }[] = [];
  const applied = new Set<string>();
  let needsVerification = false;
  if (session && (role === 'nurse' || role === 'agency') && status === 'open') {
    const q = supabase.from('nurse_profiles').select('id, display_name, verification_status, is_published');
    const { data: mine } = await (role === 'nurse' ? q.eq('user_id', session.userId) : q.eq('agency_id', session.userId));
    const list = (mine ?? []) as any[];
    applicants = list.filter((n) => n.verification_status === 'verified' && n.is_published).map((n) => ({ id: n.id, name: n.display_name }));
    needsVerification = role === 'nurse' && applicants.length === 0;
    if (list.length) {
      const { data: apps } = await supabase.from('applications').select('nurse_id').eq('case_id', id);
      (apps ?? []).forEach((a: any) => applied.add(a.nurse_id));
    }
  }
  const available = applicants.filter((n) => !applied.has(n.id));
  const loginHref = `${href(locale, '/login')}?next=${encodeURIComponent(href(locale, `/cases/${id}`))}`;
  const ShiftIcon = c.shift === 'night' ? Moon : Sun;

  return (
    <div className="container py-8 lg:py-10">
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={status} label={(dict.enums.caseStatus as Record<string, string>)[status]} />
              {c.specialization_id && <Badge tone="teal">{ref.specName.get(c.specialization_id)}</Badge>}
              {isFeatured(c.featured_until) && <Badge tone="amber">{t.featured}</Badge>}
            </div>
            <h1 className="mt-3 text-2xl font-bold">{c.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {t.publishedBy}: {c.owner_role === 'agency' ? `${c.agency_name ?? dict.roles.agency}${c.agency_verified ? ` · ${t.verifiedAgency}` : ''}` : t.patientFamily} · {t.posted} {formatDate(c.created_at, locale)}
            </p>
            <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
              <div className="flex items-center gap-2"><MapPin className="h-4 w-4 text-brand-600" />{placeLabel(ref, c.governorate_id, c.city_id)}</div>
              <div className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-brand-600" />{t.starts}: {formatDate(c.start_date, locale)}</div>
              <div className="flex items-center gap-2"><ShiftIcon className="h-4 w-4 text-brand-600" />{(dict.enums.shift as Record<string, string>)[c.shift]}{c.hours_per_day ? ` · ${c.hours_per_day}h` : ''}</div>
              <div className="flex items-center gap-2"><Clock className="h-4 w-4 text-brand-600" />{t.duration}: {c.duration_days === 1 ? dict.common.day : fmt(dict.common.days, { n: c.duration_days })}</div>
              <div className="flex items-center gap-2 font-semibold" dir="ltr"><Wallet className="h-4 w-4 text-teal-600" />{budgetLabel(c, dict)}</div>
            </div>
          </Card>

          <Card>
            <CardHeader><CardTitle>{t.careSummary}</CardTitle></CardHeader>
            <CardContent>
              <p className="whitespace-pre-line leading-relaxed text-muted-foreground">{c.care_summary}</p>
              <dl className="mt-4 divide-y border-t">
                {c.patient_age_group && <InfoRow label={dict.request.ageGroup}>{(dict.enums.ageGroup as Record<string, string>)[c.patient_age_group]}</InfoRow>}
                {c.patient_gender && <InfoRow label={dict.request.patientGender}>{(dict.enums.gender as Record<string, string>)[c.patient_gender]}</InfoRow>}
                {c.preferred_gender && c.preferred_gender !== 'any' && <InfoRow label={t.preferred}>{(dict.enums.genderPref as Record<string, string>)[c.preferred_gender]}</InfoRow>}
              </dl>
            </CardContent>
          </Card>

          {priv ? (
            <Card className="border-teal-200 bg-teal-50/40">
              <CardHeader><CardTitle className="flex items-center gap-2"><Lock className="h-4 w-4 text-teal-600" />{dict.dash.patient.privateDetails}</CardTitle></CardHeader>
              <CardContent>
                <dl className="divide-y">
                  {priv.patient_name && <InfoRow label={dict.request.patientName}>{priv.patient_name}</InfoRow>}
                  {priv.patient_age != null && <InfoRow label={dict.request.patientAge}>{priv.patient_age}</InfoRow>}
                  {priv.condition && <InfoRow label={dict.request.condition}>{priv.condition}</InfoRow>}
                  {priv.care_needs && <InfoRow label={dict.request.careNeeds}>{priv.care_needs}</InfoRow>}
                  {priv.medical_notes && <InfoRow label={dict.request.medicalNotes}>{priv.medical_notes}</InfoRow>}
                  {priv.address && <InfoRow label={dict.request.address}>{priv.address}</InfoRow>}
                  {priv.contact_phone && <InfoRow label={dict.request.contactPhone}><span className="ltr-isolate">{formatPhone(priv.contact_phone)}</span></InfoRow>}
                </dl>
              </CardContent>
            </Card>
          ) : (
            <Alert tone="info"><span className="flex gap-2"><Lock className="mt-0.5 h-4 w-4 shrink-0" />{t.privacyNote}</span></Alert>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card className="shadow-lift">
            <CardHeader><CardTitle>{t.applyTitle}</CardTitle></CardHeader>
            <CardContent>
              {status !== 'open' ? <Alert tone="warning">{t.closed}</Alert>
                : !session ? <Link href={loginHref} className={buttonVariants({ className: 'w-full', size: 'lg' })}>{t.loginToApply}</Link>
                : isOwner ? (
                  <div className="space-y-3">
                    <Alert tone="info">{t.ownCase}</Alert>
                    <Link href={href(locale, `/dashboard/cases/${id}`)} className={buttonVariants({ variant: 'outline', className: 'w-full' })}>{dict.dash.patient.caseDetails}</Link>
                  </div>
                ) : role !== 'nurse' && role !== 'agency' ? <Alert tone="info">{t.onlyNurses}</Alert>
                : needsVerification ? (
                  <div className="space-y-3">
                    <Alert tone="warning">{t.needsVerification}</Alert>
                    <Link href={href(locale, '/dashboard/nurse/profile')} className={buttonVariants({ variant: 'outline', className: 'w-full' })}>{dict.dash.profile}</Link>
                  </div>
                ) : available.length === 0 ? <Alert tone="success">{applicants.length ? t.applied : t.needsVerification}</Alert>
                : <ApplyForm caseId={id} nurses={available} defaultUnit={c.price_unit} />}
            </CardContent>
          </Card>
          {session && !isOwner && <div className="flex justify-center"><ReportForm targetType="case" targetId={id} /></div>}
        </aside>
      </div>
    </div>
  );
}
