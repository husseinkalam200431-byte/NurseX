import Link from 'next/link';
import { CalendarCheck, ClipboardList, Clock, PlusCircle, Search, Users } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { StatusBadge, Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState, PageHeader, StatCard } from '@/components/common';
import { BookingsPanel } from '@/components/dashboard/bookings-panel';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadBookings } from '@/lib/dashboard-data';
import { getRefData, placeLabel } from '@/lib/refdata';
import { formatDate, todayBeirut } from '@/lib/utils';
import { fmt } from '@/lib/i18n/get-dictionary';
import { href } from '@/lib/i18n/config';
import { pageLocale } from '@/lib/page';

export default async function PatientDashboard({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, dict } = await pageLocale(params);
  const session = await requireRole(locale, ['patient']);
  const t = dict.dash.patient;
  const supabase = await createClient();
  const ref = await getRefData(locale);
  const today = todayBeirut();

  const [casesRes, bundle] = await Promise.all([
    supabase.from('nursing_cases').select('id, title, status, governorate_id, city_id, start_date, duration_days, created_at').eq('owner_id', session.userId).order('created_at', { ascending: false }).limit(50),
    loadBookings(supabase, session.userId),
  ]);
  const cases = (casesRes.data ?? []) as any[];
  const caseIds = cases.map((c) => c.id);
  const { data: apps } = caseIds.length ? await supabase.from('applications').select('case_id, status').in('case_id', caseIds) : { data: [] as any[] };
  const pendingApps = new Map<string, number>();
  (apps ?? []).forEach((a: any) => { if (a.status === 'pending') pendingApps.set(a.case_id, (pendingApps.get(a.case_id) ?? 0) + 1); });

  const activeCases = cases.filter((c) => ['pending_review', 'open', 'assigned'].includes(c.status)).length;
  const upcoming = bundle.rows.filter((r) => r.status === 'accepted' && r.end_date >= today).length;
  const pending = bundle.rows.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-8">
      <PageHeader
        title={fmt(dict.dash.welcome, { name: session.profile.full_name.split(' ')[0] })}
        subtitle={dict.roles.patient}
        actions={
          <>
            <Link href={href(locale, '/cases/new')} className={buttonVariants()}><PlusCircle className="h-4 w-4" />{t.newRequest}</Link>
            <Link href={href(locale, '/nurses')} className={buttonVariants({ variant: 'outline' })}><Search className="h-4 w-4" />{dict.nav.findNurse}</Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={t.openCases} value={activeCases} icon={<ClipboardList className="h-5 w-5" />} />
        <StatCard label={t.activeBookings} value={upcoming} icon={<CalendarCheck className="h-5 w-5" />} tone="teal" />
        <StatCard label={t.pendingRequests} value={pending} icon={<Clock className="h-5 w-5" />} tone="amber" />
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold">{dict.dash.myCases}</h2>
        {cases.length === 0 ? (
          <EmptyState icon={<ClipboardList className="h-6 w-6" />} title={dict.dash.noData} action={<Link href={href(locale, '/cases/new')} className={buttonVariants()}>{t.newRequest}</Link>} />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {cases.map((c) => (
              <Link key={c.id} href={href(locale, `/dashboard/cases/${c.id}`)} className="group block">
                <Card className="p-4 transition-all group-hover:-translate-y-0.5 group-hover:shadow-lift">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-semibold group-hover:text-primary">{c.title}</h3>
                    <StatusBadge status={c.status} label={(dict.enums.caseStatus as Record<string, string>)[c.status]} />
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{placeLabel(ref, c.governorate_id, c.city_id)} · {formatDate(c.start_date, locale)}</p>
                  <div className="mt-3 flex items-center gap-2 text-xs">
                    {(pendingApps.get(c.id) ?? 0) > 0 && <Badge tone="blue"><Users className="h-3 w-3" />{fmt(t.applicantsCount, { n: pendingApps.get(c.id) ?? 0 })}</Badge>}
                    {c.status === 'pending_review' && <Badge tone="amber">{dict.dash.pendingApproval}</Badge>}
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t.bookingHistory}</h2>
        <BookingsPanel bundle={bundle} userId={session.userId} locale={locale} dict={dict} />
      </section>
    </div>
  );
}
