import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { getDictionary } from '@/lib/i18n/get-dictionary';
import { href, isLocale } from '@/lib/i18n/config';
import { DashNav, type DashNavItem } from '@/components/layout/dash-nav';
import { Avatar } from '@/components/common';

export default async function DashboardLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const session = await requireSession(locale, href(locale, '/dashboard'));
  const dict = getDictionary(locale);
  const supabase = await createClient();
  const role = session.profile.role;
  const h = (p: string) => href(locale, p);

  const { count: unread } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
  const { count: unreadMsgs } = await supabase.from('messages').select('id', { count: 'exact', head: true }).is('read_at', null).eq('recipient_id', session.userId);

  const common: DashNavItem[] = [
    { href: h('/dashboard/messages'), label: dict.nav.messages, icon: 'messages', badge: unreadMsgs ?? 0, match: 'prefix' },
    { href: h('/dashboard/notifications'), label: dict.nav.notifications, icon: 'bell', badge: unread ?? 0, match: 'prefix' },
    { href: h('/dashboard/account'), label: dict.dash.settings, icon: 'settings', match: 'prefix' },
  ];

  let items: DashNavItem[] = [];
  if (role === 'patient') {
    items = [
      { href: h('/dashboard/patient'), label: dict.dash.overview, icon: 'overview' },
      { href: h('/cases/new'), label: dict.dash.patient.newRequest, icon: 'plus' },
      { href: h('/nurses'), label: dict.nav.findNurse, icon: 'search' },
      ...common,
    ];
  } else if (role === 'nurse') {
    items = [
      { href: h('/dashboard/nurse'), label: dict.dash.overview, icon: 'overview' },
      { href: h('/dashboard/nurse/profile'), label: dict.dash.profile, icon: 'profile', match: 'prefix' },
      { href: h('/cases'), label: dict.nav.cases, icon: 'briefcase' },
      ...common,
    ];
  } else if (role === 'agency') {
    items = [
      { href: h('/dashboard/agency'), label: dict.dash.overview, icon: 'overview' },
      { href: h('/dashboard/agency/profile'), label: dict.dash.agency.agencyProfile, icon: 'agency', match: 'prefix' },
      { href: h('/cases/new'), label: dict.dash.agency.publishCase, icon: 'plus' },
      { href: h('/cases'), label: dict.nav.cases, icon: 'briefcase' },
      ...common,
    ];
  } else {
    const [v1, v2, c1, cs, rp, ct] = await Promise.all([
      supabase.from('nurse_profiles').select('id', { count: 'exact', head: true }).eq('verification_status', 'pending'),
      supabase.from('agency_profiles').select('id', { count: 'exact', head: true }).eq('verification_status', 'pending'),
      supabase.from('certificates').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('nursing_cases').select('id', { count: 'exact', head: true }).eq('status', 'pending_review'),
      supabase.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'open'),
      supabase.from('contact_messages').select('id', { count: 'exact', head: true }).eq('handled', false),
    ]);
    const t = dict.dash.admin.tabs;
    const tab = (key: string, label: string, icon: DashNavItem['icon'], badge?: number | null): DashNavItem => ({
      href: h(`/dashboard/admin?tab=${key}`), label, icon, badge: badge ?? 0, match: 'query', tab: key,
    });
    items = [
      tab('overview', t.overview, 'overview'),
      tab('verifications', t.verifications, 'verify', (v1.count ?? 0) + (v2.count ?? 0)),
      tab('certificates', t.certificates, 'certificate', c1.count),
      tab('cases', t.cases, 'cases', cs.count),
      tab('users', t.users, 'users'),
      tab('bookings', t.bookings, 'bookings'),
      tab('reports', t.reports, 'reports', rp.count),
      tab('contact', t.contact, 'contact', ct.count),
      tab('locations', t.locations, 'locations'),
      tab('categories', t.categories, 'categories'),
      tab('professionals', t.professionals, 'verify'),
      tab('settings', t.settings, 'platform'),
      tab('audit', t.audit, 'audit'),
      ...common.slice(0, 2),
      common[2],
    ];
  }

  return (
    <div className="container py-6 lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8 lg:py-8">
      <aside className="mb-4 lg:mb-0">
        <div className="mb-3 hidden items-center gap-3 rounded-2xl border bg-card p-3 lg:flex">
          <Avatar name={session.profile.full_name} size={40} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{session.profile.full_name}</p>
            <p className="truncate text-xs text-muted-foreground">{dict.roles[role]}</p>
          </div>
        </div>
        <Suspense fallback={null}>
          <DashNav items={items} />
        </Suspense>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
