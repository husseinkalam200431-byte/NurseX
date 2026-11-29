import Link from 'next/link';
import { BadgeCheck, CalendarCheck, ClipboardList, Pencil, Star, Users } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { ActionButton } from '@/components/action-controls';
import { Avatar, EmptyState, PageHeader, StatCard, Stars } from '@/components/common';
import { BookingsPanel } from '@/components/dashboard/bookings-panel';
import { AddNurseForm } from '@/components/dashboard/agency-forms';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadBookings } from '@/lib/dashboard-data';
import { getRefData, placeLabel } from '@/lib/refdata';
import { deleteAgencyNurseAction } from '@/actions/agency';
import { formatDate } from '@/lib/utils';
import { fmt } from '@/lib/i18n/get-dictionary';
import { href } from '@/lib/i18n/config';
import { pageLocale } from '@/lib/page';

export default async function AgencyDashboard({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, dict } = await pageLocale(params);
  const session = await requireRole(locale, ['agency']);
  const t = dict.dash.agency;
  const supabase = await createClient();
  const ref = await getRefData(locale);

  const [agencyRes, nursesRes, casesRes, bundle] = await Promise.all([
    supabase.from('agency_profiles').select('*').eq('id', session.userId).maybeSingle(),
    supabase.from('nurse_profiles').select('id, display_name, headline, avatar_url, rating_avg, rating_count, verification_status, is_published, governorate_id, city_id').eq('agency_id', session.userId).order('created_at', { ascending: false }),
    supabase.from('nursing_cases').select('id, title, status, governorate_id, city_id, start_date').eq('owner_id', session.userId).order('created_at', { ascending: false }).limit(30),
    loadBookings(supabase, session.userId),
  ]);
  const agency = agencyRes.data as any;
  const nurses = (nursesRes.data ?? []) as any[];
  const cases = (casesRes.data ?? []) as any[];
  const provided = bundle.rows.filter((r) => r.patient_id !== session.userId);

  const rated = nurses.filter((n) => n.rating_count > 0);
  const avgRating = rated.length ? rated.reduce((s, n) => s + Number(n.rating_avg), 0) / rated.length : 0;
  const byStatus = ['pending', 'accepted', 'completed', 'cancelled', 'rejected'].map((s) => ({ s, n: provided.filter((r) => r.status === s).length }));
  const maxN = Math.max(1, ...byStatus.map((x) => x.n));

  return (
    <div className="space-y-8">
      <PageHeader
        title={agency?.agency_name ?? dict.roles.agency}
        subtitle={fmt(dict.dash.welcome, { name: session.profile.full_name.split(' ')[0] })}
        actions={
          <>
            <Link href={href(locale, '/cases/new')} className={buttonVariants()}>{t.publishCase}</Link>
            <Link href={href(locale, '/dashboard/agency/profile')} className={buttonVariants({ variant: 'outline' })}>{t.agencyProfile}</Link>
          </>
        }
      />

      {agency && agency.verification_status !== 'verified' && (
        <Alert tone={agency.verification_status === 'rejected' ? 'error' : 'warning'}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span><strong>{(dict.enums.verification as Record<string, string>)[agency.verification_status]}.</strong> {agency.verification_status === 'rejected' && agency.verification_note ? agency.verification_note : dict.dash.nurse.verificationHelp}</span>
            <Link href={href(locale, '/dashboard/agency/profile')} className={buttonVariants({ size: 'sm' })}>{t.requestVerification}</Link>
          </div>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label={t.totalNurses} value={nurses.length} icon={<Users className="h-5 w-5" />} />
        <StatCard label={t.verifiedNurses} value={nurses.filter((n) => n.verification_status === 'verified').length} icon={<BadgeCheck className="h-5 w-5" />} tone="teal" />
        <StatCard label={t.activeCases} value={cases.filter((c) => c.status === 'open').length} icon={<ClipboardList className="h-5 w-5" />} tone="amber" />
        <StatCard label={t.activeBookings} value={provided.filter((r) => r.status === 'accepted').length} icon={<CalendarCheck className="h-5 w-5" />} />
        <StatCard label={t.completedBookings} value={provided.filter((r) => r.status === 'completed').length} icon={<CalendarCheck className="h-5 w-5" />} tone="green" />
        <StatCard label={t.avgRating} value={avgRating ? avgRating.toFixed(1) : '—'} icon={<Star className="h-5 w-5" />} tone="amber" />
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t.myNurses}</h2>
        <Card className="p-4 sm:p-5"><AddNurseForm /></Card>
        {nurses.length === 0 ? <EmptyState icon={<Users className="h-6 w-6" />} title={t.noNurses} /> : (
          <div className="grid gap-3 md:grid-cols-2">
            {nurses.map((n) => (
              <Card key={n.id} className="p-4">
                <div className="flex items-start gap-3">
                  <Avatar name={n.display_name} src={n.avatar_url} size={48} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{n.display_name}</p>
                    <p className="truncate text-xs text-muted-foreground">{n.headline ?? placeLabel(ref, n.governorate_id, n.city_id)}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <StatusBadge status={n.verification_status} label={(dict.enums.verification as Record<string, string>)[n.verification_status]} />
                      <Badge tone={n.is_published ? 'teal' : 'neutral'}>{n.is_published ? t.nursePublished : t.nurseDraft}</Badge>
                      <Stars rating={Number(n.rating_avg)} count={n.rating_count || undefined} noRatingLabel={dict.nurses.noRating} />
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href={href(locale, `/dashboard/agency/nurses/${n.id}`)} className={buttonVariants({ size: 'sm', variant: 'secondary' })}><Pencil className="h-3.5 w-3.5" />{dict.common.edit}</Link>
                  {n.verification_status === 'verified' && n.is_published && <Link href={href(locale, `/nurses/${n.id}`)} className={buttonVariants({ size: 'sm', variant: 'ghost' })}>{dict.nurses.viewProfile}</Link>}
                  <ActionButton action={deleteAgencyNurseAction.bind(null, n.id)} size="sm" variant="ghost" confirm>{t.deleteNurse}</ActionButton>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t.casesPublished}</h2>
        {cases.length === 0 ? <EmptyState icon={<ClipboardList className="h-6 w-6" />} title={dict.dash.noData} action={<Link href={href(locale, '/cases/new')} className={buttonVariants()}>{t.publishCase}</Link>} /> : (
          <div className="grid gap-2 md:grid-cols-2">
            {cases.map((c) => (
              <Link key={c.id} href={href(locale, `/dashboard/cases/${c.id}`)} className="group block">
                <Card className="flex items-center justify-between gap-3 p-3 transition-shadow group-hover:shadow-lift">
                  <div className="min-w-0"><p className="truncate font-medium group-hover:text-primary">{c.title}</p><p className="text-xs text-muted-foreground">{placeLabel(ref, c.governorate_id, c.city_id)} · {formatDate(c.start_date, locale)}</p></div>
                  <StatusBadge status={c.status} label={(dict.enums.caseStatus as Record<string, string>)[c.status]} />
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t.performance} · {t.bookingsByStatus}</h2>
        <Card className="space-y-3 p-5">
          {byStatus.map(({ s, n }) => (
            <div key={s} className="flex items-center gap-3 text-sm">
              <span className="w-24 shrink-0 text-muted-foreground">{(dict.enums.bookingStatus as Record<string, string>)[s]}</span>
              <div className="h-3 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-teal-500" style={{ width: `${(n / maxN) * 100}%` }} /></div>
              <strong className="w-8 text-end" dir="ltr">{n}</strong>
            </div>
          ))}
        </Card>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t.bookings}</h2>
        <BookingsPanel bundle={bundle} userId={session.userId} locale={locale} dict={dict} />
      </section>
    </div>
  );
}
