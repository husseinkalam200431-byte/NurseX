import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExternalLink, Lock, Sparkles, Star } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { ActionButton } from '@/components/action-controls';
import { Avatar, EmptyState, InfoRow, PageHeader, Stars } from '@/components/common';
import { NurseCard, budgetLabel, type NurseCardData } from '@/components/marketplace/cards';
import { requireSession } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { getRefData, placeLabel } from '@/lib/refdata';
import { acceptApplicationAction, assignNurseAction, cancelCaseAction, rejectApplicationAction } from '@/actions/cases';
import { formatDate, formatUsd } from '@/lib/utils';
import { formatPhone } from '@/lib/phone';
import { fmt } from '@/lib/i18n/get-dictionary';
import { href } from '@/lib/i18n/config';
import { pageLocale } from '@/lib/page';

type Params = Promise<{ locale: string; id: string }>;

/** Owner view of a case (patient or agency; admins can open it too): details, private data, applications, smart matches. */
export default async function OwnerCasePage({ params }: { params: Params }) {
  const { locale: rawLocale, id } = await params;
  const { locale, dict } = await pageLocale(Promise.resolve({ locale: rawLocale }));
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const session = await requireSession(locale, href(locale, `/dashboard/cases/${id}`));
  const t = dict.dash.patient;
  const supabase = await createClient();
  const ref = await getRefData(locale);

  const { data: c } = await supabase.from('nursing_cases').select('*').eq('id', id).maybeSingle();
  if (!c) notFound();
  const isOwner = c.owner_id === session.userId;
  const isAdmin = session.profile.role === 'admin';
  if (!isOwner && !isAdmin) notFound();
  const editable = isOwner && ['pending_review', 'open'].includes(c.status);

  const [privRes, appsRes, matchRes, ownNursesRes] = await Promise.all([
    supabase.from('case_private_details').select('*').eq('case_id', id).maybeSingle(),
    supabase.from('applications').select('*').eq('case_id', id).order('created_at', { ascending: false }),
    isOwner && ['open', 'pending_review'].includes(c.status) ? supabase.rpc('match_nurses_for_case', { p_case: id, p_limit: 6 }) : Promise.resolve({ data: [] as any[] }),
    isOwner && c.owner_role === 'agency' && c.status === 'open'
      ? supabase.from('nurse_profiles').select('id, display_name').eq('agency_id', session.userId).eq('verification_status', 'verified').eq('is_published', true)
      : Promise.resolve({ data: [] as any[] }),
  ]);
  const priv = privRes.data as any;
  const apps = (appsRes.data ?? []) as any[];
  const matches = (matchRes.data ?? []) as any[];
  const ownNurses = (ownNursesRes.data ?? []) as any[];

  const nurseIds = Array.from(new Set(apps.map((a) => a.nurse_id)));
  const { data: nurseRows } = nurseIds.length
    ? await supabase.from('nurse_profiles').select('id, display_name, headline, avatar_url, rating_avg, rating_count, years_experience, governorate_id, city_id').in('id', nurseIds)
    : { data: [] as any[] };
  const nurseMap = new Map<string, any>((nurseRows ?? []).map((n: any) => [n.id, n]));

  const matchCards: NurseCardData[] = matches.map((m) => ({
    id: m.nurse_id, display_name: m.display_name, headline: m.headline, avatar_url: m.avatar_url, rating_avg: Number(m.rating_avg), rating_count: m.rating_count,
    years_experience: m.years_experience, hourly_rate_usd: m.hourly_rate_usd, shift_rate_usd: m.shift_rate_usd, daily_rate_usd: m.daily_rate_usd,
    place: placeLabel(ref, m.governorate_id, m.city_id), specs: [], reasons: m.reasons ?? [], score: Math.min(100, Math.round((m.score / 105) * 100)),
  }));

  return (
    <div className="space-y-8">
      <PageHeader
        title={c.title}
        subtitle={`${placeLabel(ref, c.governorate_id, c.city_id)} · ${formatDate(c.start_date, locale)} · ${c.duration_days === 1 ? dict.common.day : fmt(dict.common.days, { n: c.duration_days })}`}
        actions={
          <>
            <StatusBadge status={c.status} label={(dict.enums.caseStatus as Record<string, string>)[c.status]} />
            {c.status === 'open' && <Link href={href(locale, `/cases/${id}`)} className={buttonVariants({ variant: 'outline', size: 'sm' })}><ExternalLink className="h-4 w-4" />{t.caseDetails}</Link>}
            {editable && <Link href={href(locale, `/dashboard/cases/${id}/edit`)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>{dict.request.editButton}</Link>}
            {editable && <ActionButton action={cancelCaseAction.bind(null, id)} variant="outline" size="sm" confirm>{t.cancelCase}</ActionButton>}
          </>
        }
      />

      {c.status === 'pending_review' && <Alert tone="warning">{dict.dash.pendingApproval}</Alert>}
      {c.status === 'rejected' && <Alert tone="error">{(dict.enums.caseStatus as Record<string, string>).rejected}{c.admin_note ? `: ${c.admin_note}` : ''}</Alert>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{t.caseDetails}</CardTitle></CardHeader>
          <CardContent>
            <p className="whitespace-pre-line text-sm text-muted-foreground">{c.care_summary}</p>
            <dl className="mt-3 divide-y border-t">
              <InfoRow label={dict.request.shift}>{(dict.enums.shift as Record<string, string>)[c.shift]}</InfoRow>
              <InfoRow label={dict.cases.budget}><span dir="ltr">{budgetLabel(c, dict)}</span></InfoRow>
              {c.specialization_id && <InfoRow label={dict.request.specialty}>{ref.specName.get(c.specialization_id)}</InfoRow>}
            </dl>
          </CardContent>
        </Card>
        <Card className="border-teal-200 bg-teal-50/40">
          <CardHeader><CardTitle className="flex items-center gap-2"><Lock className="h-4 w-4 text-teal-600" />{t.privateDetails}</CardTitle></CardHeader>
          <CardContent>
            {priv ? (
              <dl className="divide-y">
                {priv.patient_name && <InfoRow label={dict.request.patientName}>{priv.patient_name}</InfoRow>}
                {priv.patient_age != null && <InfoRow label={dict.request.patientAge}>{priv.patient_age}</InfoRow>}
                {priv.condition && <InfoRow label={dict.request.condition}>{priv.condition}</InfoRow>}
                {priv.care_needs && <InfoRow label={dict.request.careNeeds}>{priv.care_needs}</InfoRow>}
                {priv.medical_notes && <InfoRow label={dict.request.medicalNotes}>{priv.medical_notes}</InfoRow>}
                {priv.address && <InfoRow label={dict.request.address}>{priv.address}</InfoRow>}
                {priv.contact_phone && <InfoRow label={dict.request.contactPhone}><span className="ltr-isolate">{formatPhone(priv.contact_phone)}</span></InfoRow>}
              </dl>
            ) : <p className="text-sm text-muted-foreground">—</p>}
          </CardContent>
        </Card>
      </div>

      {/* agency: assign one of its own nurses */}
      {ownNurses.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">{dict.dash.agency.assignTitle}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {ownNurses.map((n) => (
              <Card key={n.id} className="flex items-center justify-between gap-3 p-3">
                <span className="font-medium">{n.display_name}</span>
                <ActionButton action={assignNurseAction.bind(null, id, n.id)} size="sm" variant="teal">{dict.dash.agency.assign}</ActionButton>
              </Card>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t.applications} ({apps.length})</h2>
        {apps.length === 0 ? <EmptyState title={t.noApplications} /> : (
          <div className="space-y-3">
            {apps.map((a) => {
              const n = nurseMap.get(a.nurse_id);
              return (
                <Card key={a.id} className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={n?.display_name ?? '?'} src={n?.avatar_url} size={44} />
                      <div>
                        <p className="font-semibold">{n?.display_name ?? dict.dash.patient.nurse}</p>
                        {n && <div className="flex items-center gap-3 text-xs text-muted-foreground"><Stars rating={Number(n.rating_avg)} count={n.rating_count || undefined} noRatingLabel={dict.nurses.noRating} /><span>{fmt(dict.common.years, { n: n.years_experience })}</span></div>}
                      </div>
                    </div>
                    <div className="text-end">
                      <StatusBadge status={a.status} label={(dict.enums.applicationStatus as Record<string, string>)[a.status]} />
                      {a.proposed_rate_usd != null && <p className="mt-1 text-sm font-semibold" dir="ltr">{formatUsd(a.proposed_rate_usd)} <span className="text-xs font-normal text-muted-foreground">{(dict.enums.priceUnit as Record<string, string>)[a.proposed_unit ?? 'day']}</span></p>}
                    </div>
                  </div>
                  {a.message && <p className="mt-3 rounded-lg bg-muted/60 px-3 py-2 text-sm text-muted-foreground">{a.message}</p>}
                  <div className="mt-4 flex flex-wrap items-start gap-2">
                    {isOwner && a.status === 'pending' && c.status === 'open' && (
                      <>
                        <ActionButton action={acceptApplicationAction.bind(null, a.id)} size="sm">{t.accept}</ActionButton>
                        <ActionButton action={rejectApplicationAction.bind(null, a.id)} size="sm" variant="outline">{t.reject}</ActionButton>
                      </>
                    )}
                    {n && <Link href={href(locale, `/nurses/${a.nurse_id}`)} className={buttonVariants({ size: 'sm', variant: 'ghost' })}>{dict.nurses.viewProfile}</Link>}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {matchCards.length > 0 && (
        <section>
          <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold"><Sparkles className="h-5 w-5 text-teal-600" />{t.matches}</h2>
          <p className="mb-3 text-sm text-muted-foreground">{t.matchesHint}</p>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{matchCards.map((m) => <NurseCard key={m.id} n={m} dict={dict} locale={locale} />)}</div>
        </section>
      )}
      {isOwner && ['open', 'pending_review'].includes(c.status) && matchCards.length === 0 && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Star className="h-4 w-4" />{t.noMatches}</p>
      )}
    </div>
  );
}
