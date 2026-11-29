import Link from 'next/link';
import { BadgeCheck, CalendarCheck, Clock, Sparkles, Star } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { ActionButton } from '@/components/action-controls';
import { EmptyState, PageHeader, StatCard } from '@/components/common';
import { BookingsPanel } from '@/components/dashboard/bookings-panel';
import { CaseCard, type CaseCardData } from '@/components/marketplace/cards';
import { profileCompleteness } from '@/components/dashboard/nurse-workspace';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadBookings } from '@/lib/dashboard-data';
import { getRefData, placeLabel } from '@/lib/refdata';
import { withdrawApplicationAction } from '@/actions/cases';
import { formatDateTime } from '@/lib/utils';
import { fmt } from '@/lib/i18n/get-dictionary';
import { href } from '@/lib/i18n/config';
import { pageLocale } from '@/lib/page';

export default async function NurseDashboard({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, dict } = await pageLocale(params);
  const session = await requireRole(locale, ['nurse']);
  const t = dict.dash.nurse;
  const supabase = await createClient();
  const ref = await getRefData(locale);

  const { data: nurse } = await supabase.from('nurse_profiles').select('*').eq('user_id', session.userId).maybeSingle();
  if (!nurse) return <Alert tone="error">{dict.errors.notFound}</Alert>;

  const verified = nurse.verification_status === 'verified';
  const [bundle, completeness, appsRes, shiftsRes, recRes] = await Promise.all([
    loadBookings(supabase, session.userId),
    profileCompleteness(supabase, nurse),
    supabase.from('applications').select('id, case_id, status, proposed_rate_usd, created_at').eq('nurse_id', nurse.id).order('created_at', { ascending: false }).limit(30),
    supabase.from('shifts').select('id, booking_id, starts_at, ends_at, status').eq('nurse_id', nurse.id).eq('status', 'scheduled').gte('ends_at', new Date().toISOString()).order('starts_at').limit(8),
    verified && nurse.is_published ? supabase.rpc('recommended_cases_for_nurse', { p_nurse: nurse.id, p_limit: 6 }) : Promise.resolve({ data: [] as any[] }),
  ]);

  const apps = (appsRes.data ?? []) as any[];
  const caseIds = apps.map((a) => a.case_id);
  const rec = (recRes.data ?? []) as { case_id: string; reasons: string[] }[];
  const [titleRes, openRes] = await Promise.all([
    caseIds.length ? supabase.from('participant_cases').select('id, title, status').in('id', caseIds) : Promise.resolve({ data: [] as any[] }),
    rec.length ? supabase.from('open_cases').select('*').in('id', rec.map((r) => r.case_id)) : Promise.resolve({ data: [] as any[] }),
  ]);
  const caseTitle = new Map<string, any>((titleRes.data ?? []).map((c: any) => [c.id, c]));
  const reasonsByCase = new Map(rec.map((r) => [r.case_id, r.reasons]));
  const recCards: CaseCardData[] = ((openRes.data ?? []) as any[])
    .map((r) => ({
      id: r.id, title: r.title, care_summary: r.care_summary, specialization: r.specialization_id ? ref.specName.get(r.specialization_id) : undefined,
      place: placeLabel(ref, r.governorate_id, r.city_id), start_date: r.start_date, duration_days: r.duration_days, shift: r.shift, budget_min_usd: r.budget_min_usd,
      budget_max_usd: r.budget_max_usd, price_unit: r.price_unit, created_at: r.created_at, featured_until: r.featured_until, owner_role: r.owner_role,
      agency_name: r.agency_name, agency_verified: r.agency_verified, reasons: reasonsByCase.get(r.id),
    }))
    .sort((a, b) => rec.findIndex((x) => x.case_id === a.id) - rec.findIndex((x) => x.case_id === b.id));

  const pendingRequests = bundle.rows.filter((r) => r.status === 'pending');
  const others = bundle.rows.filter((r) => r.status !== 'pending');
  const shifts = (shiftsRes.data ?? []) as any[];
  const bookingById = new Map(bundle.rows.map((r) => [r.id, r]));

  return (
    <div className="space-y-8">
      <PageHeader
        title={fmt(dict.dash.welcome, { name: session.profile.full_name.split(' ')[0] })}
        subtitle={dict.roles.nurse}
        actions={<Link href={href(locale, '/dashboard/nurse/profile')} className={buttonVariants({ variant: 'outline' })}>{dict.dash.profile}</Link>}
      />

      {!verified && (
        <Alert tone={nurse.verification_status === 'rejected' ? 'error' : 'warning'}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span><strong>{(dict.enums.verification as Record<string, string>)[nurse.verification_status]}.</strong> {t.verificationHelp}</span>
            <Link href={href(locale, '/dashboard/nurse/profile')} className={buttonVariants({ size: 'sm' })}>{t.verificationTitle}</Link>
          </div>
        </Alert>
      )}
      {verified && !nurse.is_published && <Alert tone="info">{t.profileHidden}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t.myRating} value={Number(nurse.rating_avg) ? Number(nurse.rating_avg).toFixed(1) : '—'} icon={<Star className="h-5 w-5" />} tone="amber" />
        <StatCard label={t.incomingRequests} value={pendingRequests.length} icon={<Clock className="h-5 w-5" />} tone="blue" />
        <StatCard label={dict.dash.agency.completedBookings} value={nurse.completed_bookings} icon={<CalendarCheck className="h-5 w-5" />} tone="green" />
        <StatCard label={t.completion} value={`${completeness}%`} icon={<BadgeCheck className="h-5 w-5" />} tone="teal" />
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t.incomingRequests}</h2>
        <BookingsPanel bundle={bundle} rows={pendingRequests} userId={session.userId} locale={locale} dict={dict} />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t.upcomingShifts}</h2>
        {shifts.length === 0 ? <EmptyState title={t.noShifts} icon={<CalendarCheck className="h-6 w-6" />} /> : (
          <div className="grid gap-2 sm:grid-cols-2">
            {shifts.map((s) => {
              const b = bookingById.get(s.booking_id);
              return (
                <Card key={s.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                  <div><p className="font-medium" dir="ltr">{formatDateTime(s.starts_at, locale)}</p><p className="text-xs text-muted-foreground">{b ? bundle.patients.get(b.patient_id) ?? t.client : t.client}</p></div>
                  <StatusBadge status={s.status} label={(dict.enums.shiftShort as Record<string, string>)[s.status]} />
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">{dict.dash.myBookings}</h2>
        <BookingsPanel bundle={bundle} rows={others} userId={session.userId} locale={locale} dict={dict} />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t.myApplications}</h2>
        {apps.length === 0 ? <EmptyState title={dict.dash.noData} action={<Link href={href(locale, '/cases')} className={buttonVariants()}>{dict.nav.cases}</Link>} /> : (
          <div className="grid gap-2 md:grid-cols-2">
            {apps.map((a) => {
              const c = caseTitle.get(a.case_id);
              return (
                <Card key={a.id} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <Link href={href(locale, `/cases/${a.case_id}`)} className="block truncate font-medium hover:text-primary">{c?.title ?? dict.nav.cases}</Link>
                    <StatusBadge status={a.status} label={(dict.enums.applicationStatus as Record<string, string>)[a.status]} />
                  </div>
                  {a.status === 'pending' && <ActionButton action={withdrawApplicationAction.bind(null, a.id)} size="sm" variant="outline" confirm>{t.withdraw}</ActionButton>}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><Sparkles className="h-5 w-5 text-teal-600" />{t.recommended}</h2>
        {recCards.length === 0 ? (
          <EmptyState title={dict.cases.emptyTitle} text={verified ? dict.cases.emptyText : t.profileHidden} action={<Link href={href(locale, '/cases')} className={buttonVariants({ variant: 'outline' })}>{dict.nav.cases}</Link>} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{recCards.map((c) => <CaseCard key={c.id} c={c} dict={dict} locale={locale} />)}</div>
        )}
      </section>
    </div>
  );
}
