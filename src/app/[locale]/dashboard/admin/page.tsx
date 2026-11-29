import Link from 'next/link';
import { Users, Stethoscope, Building2, Briefcase, ClipboardCheck, ShieldCheck, FileText, CalendarCheck, Flag, Mail } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Input, Select, Field } from '@/components/ui/form-controls';
import { ActionButton, ActionForm } from '@/components/action-controls';
import { EmptyState, PageHeader, StatCard, isFeatured } from '@/components/common';
import { ReportControls, ReviewControls } from '@/components/dashboard/admin-controls';
import { requireRole } from '@/lib/auth';
import { RetentionControls } from '@/components/dashboard/retention-controls';
import { BlockerList } from '@/components/dashboard/professional-forms';
import { EligibilityForm, ProfessionalMaintenance, ScopeRuleForm, SuspendControl } from '@/components/dashboard/professional-admin-controls';
import { createClient } from '@/lib/supabase/server';
import { getRefData } from '@/lib/refdata';
import { first, pageLocale, type SearchParams } from '@/lib/page';
import { formatDate, formatDateTime, formatUsd } from '@/lib/utils';
import { href } from '@/lib/i18n/config';
import {
  addCityAction, addGovernorateAction, addSpecializationAction, adminCancelBookingAction, markContactHandledAction,
  reviewCaseAction, reviewCertificateAction, reviewSupervisionAction, reviewVerificationAction, setCasesRequireApprovalAction, setFeaturedAction,
  setUserStatusAction, toggleActiveAction, updateReportAction,
} from '@/actions/admin';

const TABS = ['overview', 'verifications', 'certificates', 'cases', 'users', 'bookings', 'reports', 'contact', 'locations', 'categories', 'professionals', 'settings', 'audit'] as const;
type Tab = (typeof TABS)[number];
const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;

export default async function AdminPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, dict } = await pageLocale(params);
  const session = await requireRole(locale, ['admin']);
  const raw = first((await searchParams).tab);
  const tab: Tab = (TABS as readonly string[]).includes(raw) ? (raw as Tab) : 'overview';
  const a = dict.dash.admin;
  const supabase = await createClient();
  const ref = await getRefData(locale);
  // `enums.weekdays` is a string[], so go through unknown (a direct cast fails the type-check)
  const en = dict.enums as unknown as Record<string, Record<string, string>>;
  const head = (s: string) => <h2 className="mb-3 text-lg font-semibold">{s}</h2>;
  const none = <EmptyState title={a.noItems} />;

  let body: React.ReactNode = null;

  if (tab === 'overview') {
    const c = (t: string, f?: (q: any) => any) => count(f ? f(supabase.from(t).select('id', { count: 'exact', head: true })) : supabase.from(t).select('id', { count: 'exact', head: true }));
    const [users, nurses, agencies, openCases, pendingCases, pv1, pv2, pc, bookings, completed, reports, msgs] = await Promise.all([
      c('profiles'),
      c('nurse_profiles', (q) => q.eq('verification_status', 'verified')),
      c('agency_profiles', (q) => q.eq('verification_status', 'verified')),
      c('nursing_cases', (q) => q.eq('status', 'open')),
      c('nursing_cases', (q) => q.eq('status', 'pending_review')),
      c('nurse_profiles', (q) => q.eq('verification_status', 'pending')),
      c('agency_profiles', (q) => q.eq('verification_status', 'pending')),
      c('certificates', (q) => q.eq('status', 'pending')),
      c('bookings'),
      c('bookings', (q) => q.eq('status', 'completed')),
      c('reports', (q) => q.eq('status', 'open')),
      c('contact_messages', (q) => q.eq('handled', false)),
    ]);
    const k = a.kpi;
    body = (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={k.users} value={users} icon={<Users className="h-5 w-5" />} />
        <StatCard label={k.nurses} value={nurses} icon={<Stethoscope className="h-5 w-5" />} tone="teal" />
        <StatCard label={k.agencies} value={agencies} icon={<Building2 className="h-5 w-5" />} tone="teal" />
        <StatCard label={k.openCases} value={openCases} icon={<Briefcase className="h-5 w-5" />} />
        <StatCard label={k.pendingCases} value={pendingCases} icon={<ClipboardCheck className="h-5 w-5" />} tone="amber" />
        <StatCard label={k.pendingVerif} value={pv1 + pv2} icon={<ShieldCheck className="h-5 w-5" />} tone="amber" />
        <StatCard label={k.pendingCerts} value={pc} icon={<FileText className="h-5 w-5" />} tone="amber" />
        <StatCard label={k.bookings} value={bookings} icon={<CalendarCheck className="h-5 w-5" />} />
        <StatCard label={k.completed} value={completed} icon={<CalendarCheck className="h-5 w-5" />} tone="green" />
        <StatCard label={k.openReports} value={reports} icon={<Flag className="h-5 w-5" />} tone="amber" />
        <StatCard label={k.messages} value={msgs} icon={<Mail className="h-5 w-5" />} tone="amber" />
      </div>
    );
  }

  if (tab === 'verifications') {
    const [n, g] = await Promise.all([
      supabase.from('nurse_profiles').select('id, display_name, headline, years_experience, governorate_id, city_id, agency_id, category_id, created_at').eq('verification_status', 'pending').order('created_at'),
      supabase.from('agency_profiles').select('id, agency_name, description, governorate_id, city_id, created_at').eq('verification_status', 'pending').order('created_at'),
    ]);
    const nurseIds = (n.data ?? []).map((r) => r.id);
    const agencyIds = (g.data ?? []).map((r) => r.id);
    const [np, ap, certs] = await Promise.all([
      nurseIds.length ? supabase.from('nurse_private').select('nurse_id, license_number').in('nurse_id', nurseIds) : { data: [] as any[] },
      agencyIds.length ? supabase.from('agency_private').select('agency_id, license_number').in('agency_id', agencyIds) : { data: [] as any[] },
      nurseIds.length ? supabase.from('certificates').select('nurse_id, status').in('nurse_id', nurseIds) : { data: [] as any[] },
    ]);
    const [catAll, blockerRes] = await Promise.all([
      supabase.from('professional_categories').select('id, name_en, name_ar'),
      Promise.all(nurseIds.map(async (id) => [id, ((await supabase.rpc('nurse_verification_blockers', { p_nurse: id })).data ?? []) as string[]] as const)),
    ]);
    const catLabel = new Map(((catAll.data ?? []) as any[]).map((c) => [c.id as number, (locale === 'ar' ? c.name_ar : c.name_en) as string]));
    const blockersOf = new Map<string, string[]>(blockerRes);
    const nl = new Map((np.data ?? []).map((r: any) => [r.nurse_id, r.license_number]));
    const al = new Map((ap.data ?? []).map((r: any) => [r.agency_id, r.license_number]));
    const approvedCerts = (id: string) => (certs.data ?? []).filter((c: any) => c.nurse_id === id && c.status === 'approved').length;
    const place = (gv: number | null, ct: number | null) => [ct ? ref.cityName.get(ct) : null, gv ? ref.govName.get(gv) : null].filter(Boolean).join(', ');
    const rows = [
      ...(n.data ?? []).map((r) => ({ kind: 'nurse' as const, id: r.id, name: r.display_name, sub: r.headline, place: place(r.governorate_id, r.city_id), license: nl.get(r.id), extra: `${r.years_experience} yrs · ✔ ${approvedCerts(r.id)}`, at: r.created_at, category: r.category_id ? catLabel.get(r.category_id) ?? null : null, blockers: blockersOf.get(r.id) ?? [] })),
      ...(g.data ?? []).map((r) => ({ kind: 'agency' as const, id: r.id, name: r.agency_name, sub: r.description, place: place(r.governorate_id, r.city_id), license: al.get(r.id), extra: '', at: r.created_at, category: null as string | null, blockers: [] as string[] })),
    ];
    body = rows.length === 0 ? none : (
      <div className="grid gap-3 lg:grid-cols-2">
        {rows.map((r) => (
          <Card key={`${r.kind}-${r.id}`}><CardContent className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <div><p className="font-semibold">{r.name}</p><p className="text-xs text-muted-foreground">{r.place}</p></div>
              <Badge tone={r.kind === 'nurse' ? 'blue' : 'teal'}>{r.kind === 'nurse' ? dict.roles.nurse : dict.roles.agency}</Badge>
            </div>
            {r.kind === 'nurse' && <p className="text-sm"><span className="text-muted-foreground">{dict.prof.admin.category}: </span><span className="font-medium">{r.category ?? dict.prof.categoryNotSet}</span></p>}
            {r.kind === 'nurse' && (r.blockers.length > 0 ? <BlockerList blockers={r.blockers} /> : <p className="text-xs font-medium text-emerald-700">{dict.prof.admin.complete}</p>)}
            {r.sub && <p className="line-clamp-3 text-sm text-muted-foreground">{r.sub}</p>}
            <p className="text-sm"><span className="text-muted-foreground">{a.license}: </span><span className="ltr-isolate font-medium">{r.license || '—'}</span>{r.extra && <span className="ms-3 text-xs text-muted-foreground">{r.extra}</span>}</p>
            <p className="text-xs text-muted-foreground">{a.pendingSince}: {formatDate(r.at, locale)}</p>
            <ReviewControls approve={reviewVerificationAction.bind(null, r.kind, r.id, true)} reject={reviewVerificationAction.bind(null, r.kind, r.id, false)} />
          </CardContent></Card>
        ))}
      </div>
    );
  }

  if (tab === 'certificates') {
    const { data } = await supabase.from('certificates').select('id, nurse_id, kind, title, issuer, issued_on, expires_on, file_path, created_at').eq('status', 'pending').order('created_at');
    const list = data ?? [];
    const { data: nurses } = list.length ? await supabase.from('nurse_profiles').select('id, display_name').in('id', Array.from(new Set(list.map((c) => c.nurse_id)))) : { data: [] as any[] };
    const nm = new Map((nurses ?? []).map((r: any) => [r.id, r.display_name]));
    const urls = await Promise.all(list.map(async (c) => (await supabase.storage.from('certificates').createSignedUrl(c.file_path, 900)).data?.signedUrl ?? null));
    body = list.length === 0 ? none : (
      <div className="grid gap-3 lg:grid-cols-2">
        {list.map((c, i) => (
          <Card key={c.id}><CardContent className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <div><p className="font-semibold">{c.title}</p><p className="text-xs text-muted-foreground">{nm.get(c.nurse_id) ?? dict.common.unknown} · {en.certificateKind[c.kind]}{c.issuer ? ` · ${c.issuer}` : ''}</p></div>
              {urls[i] && <a href={urls[i]!} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-primary hover:underline">{a.viewFile}</a>}
            </div>
            <p className="text-xs text-muted-foreground">{c.issued_on ? formatDate(c.issued_on, locale) : '—'} → {c.expires_on ? formatDate(c.expires_on, locale) : '—'}</p>
            <ReviewControls approve={reviewCertificateAction.bind(null, c.id, true)} reject={reviewCertificateAction.bind(null, c.id, false)} />
          </CardContent></Card>
        ))}
      </div>
    );
  }

  if (tab === 'cases') {
    const [{ data }, { data: pr }] = await Promise.all([
      supabase.from('nursing_cases').select('id, title, care_summary, governorate_id, city_id, specialization_id, start_date, duration_days, budget_min_usd, budget_max_usd, price_unit, owner_id, owner_role, created_at, featured_until').in('status', ['pending_review', 'open']).order('status').order('created_at', { ascending: false }).limit(60),
      supabase.from('nursing_cases').select('id').eq('status', 'pending_review'),
    ]);
    const pendingIds = new Set((pr ?? []).map((r) => r.id));
    const list = data ?? [];
    body = list.length === 0 ? none : (
      <div className="grid gap-3 lg:grid-cols-2">
        {list.map((c) => {
          const isPending = pendingIds.has(c.id);
          return (
            <Card key={c.id}><CardContent className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link href={href(locale, `/dashboard/cases/${c.id}`)} className="font-semibold hover:underline">{c.title}</Link>
                  <p className="text-xs text-muted-foreground">{[c.city_id ? ref.cityName.get(c.city_id) : null, ref.govName.get(c.governorate_id)].filter(Boolean).join(', ')} · {formatDate(c.start_date, locale)} · {c.duration_days}d</p>
                </div>
                <StatusBadge status={isPending ? 'pending_review' : 'open'} label={en.caseStatus[isPending ? 'pending_review' : 'open']} />
              </div>
              <p className="line-clamp-3 text-sm text-muted-foreground">{c.care_summary}</p>
              {isPending ? (
                <ReviewControls approve={reviewCaseAction.bind(null, c.id, true)} reject={reviewCaseAction.bind(null, c.id, false)} />
              ) : (
                <div className="flex items-center gap-2">
                  {isFeatured(c.featured_until) && <Badge tone="amber">{a.featuredUntil} {formatDate(c.featured_until, locale)}</Badge>}
                  <ActionButton size="sm" variant="outline" action={setFeaturedAction.bind(null, 'nursing_cases', c.id, !isFeatured(c.featured_until))}>{isFeatured(c.featured_until) ? a.unfeature : a.feature}</ActionButton>
                </div>
              )}
            </CardContent></Card>
          );
        })}
      </div>
    );
  }

  if (tab === 'users') {
    const { data } = await supabase.from('profiles').select('id, full_name, role, status, created_at').order('created_at', { ascending: false }).limit(200);
    const list = data ?? [];
    body = (
      <Card><div className="overflow-x-auto"><table className="w-full text-sm">
        <thead><tr className="border-b text-start text-xs text-muted-foreground"><th className="p-3 text-start">{dict.auth.fullName}</th><th className="p-3 text-start">{a.role}</th><th className="p-3 text-start">{a.joined}</th><th className="p-3 text-start">{dict.common.status}</th><th className="p-3" /></tr></thead>
        <tbody>
          {list.map((u) => (
            <tr key={u.id} className="border-b last:border-0">
              <td className="p-3 font-medium">{u.full_name}</td>
              <td className="p-3">{dict.roles[u.role as keyof typeof dict.roles]}</td>
              <td className="p-3 text-muted-foreground">{formatDate(u.created_at, locale)}</td>
              <td className="p-3"><Badge tone={u.status === 'active' ? 'green' : 'red'}>{u.status === 'active' ? a.active : a.suspended}</Badge></td>
              <td className="p-3 text-end">
                {u.id !== session.userId && u.role !== 'admin' && (
                  <ActionButton size="sm" variant="outline" confirm={u.status === 'active'} action={setUserStatusAction.bind(null, u.id, u.status === 'active' ? 'suspended' : 'active')}>{u.status === 'active' ? a.suspend : a.reactivate}</ActionButton>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table></div></Card>
    );
  }

  if (tab === 'bookings') {
    const { data } = await supabase.from('bookings').select('id, patient_id, nurse_id, status, start_date, end_date, total_usd, created_at').order('created_at', { ascending: false }).limit(100);
    const list = data ?? [];
    const [{ data: pp }, { data: nn }] = await Promise.all([
      list.length ? supabase.from('profiles').select('id, full_name').in('id', Array.from(new Set(list.map((b) => b.patient_id)))) : { data: [] as any[] },
      list.length ? supabase.from('nurse_profiles').select('id, display_name').in('id', Array.from(new Set(list.map((b) => b.nurse_id)))) : { data: [] as any[] },
    ]);
    const pm = new Map((pp ?? []).map((r: any) => [r.id, r.full_name]));
    const nm = new Map((nn ?? []).map((r: any) => [r.id, r.display_name]));
    body = list.length === 0 ? none : (
      <Card><div className="overflow-x-auto"><table className="w-full text-sm">
        <thead><tr className="border-b text-xs text-muted-foreground"><th className="p-3 text-start">{dict.roles.patient}</th><th className="p-3 text-start">{dict.roles.nurse}</th><th className="p-3 text-start">{dict.common.date}</th><th className="p-3 text-start">{dict.common.status}</th><th className="p-3 text-start">USD</th><th className="p-3" /></tr></thead>
        <tbody>
          {list.map((b) => (
            <tr key={b.id} className="border-b last:border-0">
              <td className="p-3">{pm.get(b.patient_id) ?? '—'}</td>
              <td className="p-3">{nm.get(b.nurse_id) ?? '—'}</td>
              <td className="p-3 whitespace-nowrap text-muted-foreground">{formatDate(b.start_date, locale)} → {formatDate(b.end_date, locale)}</td>
              <td className="p-3"><StatusBadge status={b.status} label={en.bookingStatus[b.status]} /></td>
              <td className="p-3">{b.total_usd != null ? formatUsd(b.total_usd) : '—'}</td>
              <td className="p-3 text-end">{(b.status === 'pending' || b.status === 'accepted') && <ActionButton size="sm" variant="outline" confirm action={adminCancelBookingAction.bind(null, b.id)}>{a.cancelBooking}</ActionButton>}</td>
            </tr>
          ))}
        </tbody>
      </table></div></Card>
    );
  }

  if (tab === 'reports') {
    const { data } = await supabase.from('reports').select('id, reporter_id, target_type, target_id, reason, details, status, admin_note, created_at').order('created_at', { ascending: false }).limit(100);
    const list = data ?? [];
    const { data: rp } = list.length ? await supabase.from('profiles').select('id, full_name').in('id', Array.from(new Set(list.map((r) => r.reporter_id)))) : { data: [] as any[] };
    const rn = new Map((rp ?? []).map((r: any) => [r.id, r.full_name]));
    const target = (r: { target_type: string; target_id: string }) => r.target_type === 'nurse' ? href(locale, `/nurses/${r.target_id}`) : r.target_type === 'case' ? href(locale, `/cases/${r.target_id}`) : null;
    body = list.length === 0 ? none : (
      <div className="grid gap-3 lg:grid-cols-2">
        {list.map((r) => {
          const link = target(r);
          const open = r.status === 'open' || r.status === 'investigating';
          return (
            <Card key={r.id}><CardContent className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div><p className="font-semibold">{en.reportReason[r.reason]}</p><p className="text-xs text-muted-foreground">{a.reporter}: {rn.get(r.reporter_id) ?? '—'} · {formatDateTime(r.created_at, locale)}</p></div>
                <StatusBadge status={r.status} label={en.reportStatus[r.status]} />
              </div>
              <p className="text-xs text-muted-foreground">{a.target}: {r.target_type}{link && <> · <Link href={link} className="text-primary hover:underline">{a.viewTarget}</Link></>}</p>
              {r.details && <p className="whitespace-pre-line break-words text-sm">{r.details}</p>}
              {r.admin_note && <p className="rounded-lg bg-muted p-2 text-xs"><span className="font-medium">{a.adminNote}: </span>{r.admin_note}</p>}
              {open && <ReportControls investigate={updateReportAction.bind(null, r.id, 'investigating')} resolve={updateReportAction.bind(null, r.id, 'resolved')} dismiss={updateReportAction.bind(null, r.id, 'dismissed')} />}
            </CardContent></Card>
          );
        })}
      </div>
    );
  }

  if (tab === 'contact') {
    const { data } = await supabase.from('contact_messages').select('id, name, email, subject, message, handled, created_at').order('handled').order('created_at', { ascending: false }).limit(100);
    const list = data ?? [];
    body = list.length === 0 ? none : (
      <div className="space-y-3">
        {list.map((m) => (
          <Card key={m.id}><CardContent className="space-y-2 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="font-semibold">{m.subject || '—'}</p><p className="text-xs text-muted-foreground">{m.name} · <a className="ltr-isolate text-primary hover:underline" href={`mailto:${m.email}`}>{m.email}</a> · {formatDateTime(m.created_at, locale)}</p></div>
              {m.handled ? <Badge tone="green">{a.handled}</Badge> : <ActionButton size="sm" variant="outline" action={markContactHandledAction.bind(null, m.id)}>{a.markHandled}</ActionButton>}
            </div>
            <p className="whitespace-pre-line break-words text-sm">{m.message}</p>
          </CardContent></Card>
        ))}
      </div>
    );
  }

  if (tab === 'locations') {
    const [{ data: gs }, { data: cs }] = await Promise.all([
      supabase.from('governorates').select('id, name_en, name_ar, active').order('id'),
      supabase.from('cities').select('id, governorate_id, name_en, name_ar, active').order('name_en').limit(400),
    ]);
    const nameOf = (r: { name_en: string; name_ar: string }) => (locale === 'ar' ? r.name_ar : r.name_en);
    body = (
      <div className="space-y-6">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card><CardHeader><CardTitle>{a.addGovernorate}</CardTitle></CardHeader><CardContent>
            <ActionForm action={addGovernorateAction} submitLabel={a.addGovernorate} resetOnSuccess>
              <Field label={a.nameEn} htmlFor="g_en"><Input id="g_en" name="name_en" required maxLength={80} /></Field>
              <Field label={a.nameAr} htmlFor="g_ar"><Input id="g_ar" name="name_ar" required maxLength={80} dir="rtl" /></Field>
            </ActionForm>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>{a.addCity}</CardTitle></CardHeader><CardContent>
            <ActionForm action={addCityAction} submitLabel={a.addCity} resetOnSuccess>
              <Field label={dict.common.governorate} htmlFor="c_gov"><Select id="c_gov" name="governorate_id" required defaultValue="">
                <option value="" disabled>—</option>{(gs ?? []).map((g) => <option key={g.id} value={g.id}>{nameOf(g)}</option>)}
              </Select></Field>
              <Field label={a.nameEn} htmlFor="c_en"><Input id="c_en" name="name_en" required maxLength={80} /></Field>
              <Field label={a.nameAr} htmlFor="c_ar"><Input id="c_ar" name="name_ar" required maxLength={80} dir="rtl" /></Field>
            </ActionForm>
          </CardContent></Card>
        </div>
        {(gs ?? []).map((g) => (
          <Card key={g.id}>
            <CardHeader className="flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">{nameOf(g)}</CardTitle>
              <ActionButton size="sm" variant="outline" action={toggleActiveAction.bind(null, 'governorates', g.id, !g.active)}>{g.active ? a.active : a.disabledByDesign}</ActionButton>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-1.5">
              {(cs ?? []).filter((c) => c.governorate_id === g.id).map((c) => (
                <ActionButton key={c.id} size="sm" variant={c.active ? 'secondary' : 'ghost'} className={c.active ? '' : 'line-through opacity-60'} action={toggleActiveAction.bind(null, 'cities', c.id, !c.active)}>{nameOf(c)}</ActionButton>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (tab === 'categories') {
    const { data } = await supabase.from('specializations').select('id, name_en, name_ar, active').order('name_en');
    const nameOf = (r: { name_en: string; name_ar: string }) => (locale === 'ar' ? r.name_ar : r.name_en);
    body = (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card><CardContent className="flex flex-wrap gap-1.5 p-4">
          {(data ?? []).map((s) => <ActionButton key={s.id} size="sm" variant={s.active ? 'secondary' : 'ghost'} className={s.active ? '' : 'line-through opacity-60'} action={toggleActiveAction.bind(null, 'specializations', s.id, !s.active)}>{nameOf(s)}</ActionButton>)}
        </CardContent></Card>
        <Card><CardHeader><CardTitle>{a.addSpecialty}</CardTitle></CardHeader><CardContent>
          <ActionForm action={addSpecializationAction} submitLabel={a.addSpecialty} resetOnSuccess>
            <Field label={a.nameEn} htmlFor="s_en"><Input id="s_en" name="name_en" required maxLength={80} /></Field>
            <Field label={a.nameAr} htmlFor="s_ar"><Input id="s_ar" name="name_ar" required maxLength={80} dir="rtl" /></Field>
          </ActionForm>
        </CardContent></Card>
      </div>
    );
  }

  if (tab === 'settings') {
    const [{ data: st }, { data: plans }] = await Promise.all([
      supabase.from('platform_settings').select('key, value'),
      supabase.from('plans').select('id, code, audience, name_en, name_ar, price_usd, interval, active').order('audience').order('price_usd'),
    ]);
    const s = new Map((st ?? []).map((r) => [r.key, r.value]));
    const approval = s.get('cases_require_approval') !== false;
    const locked: [string, string][] = [
      [a.paymentsEnabled, 'payments_enabled'], [a.commission, 'commission_enabled'], [a.subscriptionsEnabled, 'subscriptions_enabled'], [a.featuredEnabled, 'featured_enabled'],
    ];
    body = (
      <div className="max-w-3xl space-y-4">
        <Alert tone="info">{a.paymentsNote}</Alert>
        <Card><CardContent className="flex items-center justify-between gap-3 p-4">
          <div><p className="font-medium">{a.casesRequireApproval}</p><Badge tone={approval ? 'green' : 'neutral'} className="mt-1">{approval ? a.active : a.disabledByDesign}</Badge></div>
          <ActionButton variant="outline" size="sm" action={setCasesRequireApprovalAction.bind(null, !approval)}>{a.toggle}</ActionButton>
        </CardContent></Card>
        <Card><CardContent className="divide-y p-0">
          {locked.map(([label, key]) => (
            <div key={key} className="flex items-center justify-between gap-3 p-4">
              <span className="font-medium">{label}{key === 'commission_enabled' && <span className="ms-2 text-xs text-muted-foreground">{a.commissionRate}: {String(s.get('commission_rate') ?? 0)}</span>}</span>
              <Badge tone="neutral">{a.disabledByDesign}</Badge>
            </div>
          ))}
        </CardContent></Card>
        <Card><CardHeader><CardTitle>{dict.privacy.retentionTitle}</CardTitle></CardHeader><CardContent><RetentionControls days={Number(s.get('retention_case_private_days') ?? 365)} /></CardContent></Card>
        <Card><CardHeader><CardTitle>{a.plans}</CardTitle></CardHeader><CardContent className="space-y-2">
          {(plans ?? []).length === 0 ? <p className="text-sm text-muted-foreground">{dict.dash.noData}</p> : (plans ?? []).map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
              <span>{locale === 'ar' ? p.name_ar : p.name_en} <span className="text-xs text-muted-foreground">({dict.roles[p.audience as 'nurse' | 'agency']})</span></span>
              <span className="flex items-center gap-2"><span className="ltr-isolate">{formatUsd(p.price_usd)} / {p.interval}</span><Badge tone={p.active ? 'green' : 'neutral'}>{p.active ? a.active : a.disabledByDesign}</Badge></span>
            </div>
          ))}
        </CardContent></Card>
      </div>
    );
  }


  if (tab === 'professionals') {
    const pa = dict.prof.admin;
    const [catRes, supRes, ruleRes, nurseRes] = await Promise.all([
      supabase.from('professional_categories').select('id, name_en, name_ar, is_active').order('sort_order'),
      supabase.from('supervision_arrangements').select('id, nurse_id, supervisor_type, supervisor_name, supervisor_license_ref, starts_on, ends_on, created_at').eq('status', 'pending').order('created_at'),
      supabase.from('category_scope_rules').select('id, category_id, specialization_id, independent_home_care, source_note, confirmed_by, confirmed_on').order('category_id').order('specialization_id', { ascending: true, nullsFirst: true }),
      supabase.from('nurse_profiles').select('id, display_name, category_id, verification_status, suspended_at, suspension_reason').order('suspended_at', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }).limit(50),
    ]);
    const cats = (catRes.data ?? []) as any[];
    const catLabel = new Map(cats.map((c) => [c.id as number, (locale === 'ar' ? c.name_ar : c.name_en) as string]));
    const sups = (supRes.data ?? []) as any[];
    const nurses = (nurseRes.data ?? []) as any[];
    const supNurseIds = Array.from(new Set(sups.map((s) => s.nurse_id as string)));
    const [supNames, privRes] = await Promise.all([
      supNurseIds.length ? supabase.from('nurse_profiles').select('id, display_name').in('id', supNurseIds) : { data: [] as any[] },
      nurses.length ? supabase.from('nurse_private').select('nurse_id, is_non_lebanese, eligibility_status').in('nurse_id', nurses.map((n) => n.id)) : { data: [] as any[] },
    ]);
    const supName = new Map(((supNames.data ?? []) as any[]).map((r) => [r.id as string, r.display_name as string]));
    const priv = new Map(((privRes.data ?? []) as any[]).map((r) => [r.nurse_id as string, r]));
    const rules = (ruleRes.data ?? []) as any[];
    const types = dict.prof.supervisorTypes as Record<string, string>;
    body = (
      <div className="space-y-6">
        <Alert tone="info">{dict.prof.scopeNotice}</Alert>
        <Alert tone="warning">{pa.healthAideNote}</Alert>

        <section>
          {head(pa.pendingSupervision)}
          {sups.length === 0 ? <EmptyState title={pa.noPending} /> : (
            <div className="grid gap-3 lg:grid-cols-2">
              {sups.map((s) => (
                <Card key={s.id}><CardContent className="space-y-3 p-4">
                  <div>
                    <p className="font-semibold">{supName.get(s.nurse_id) ?? dict.common.unknown}</p>
                    <p className="text-sm text-muted-foreground">{types[s.supervisor_type] ?? s.supervisor_type}: <strong>{s.supervisor_name}</strong>{s.supervisor_license_ref && <span className="ltr-isolate ms-2">{s.supervisor_license_ref}</span>}</p>
                    <p className="text-xs text-muted-foreground">{s.starts_on ? formatDate(s.starts_on, locale) : '—'} → {s.ends_on ? formatDate(s.ends_on, locale) : '—'}</p>
                  </div>
                  <ReviewControls approve={reviewSupervisionAction.bind(null, s.id, true)} reject={reviewSupervisionAction.bind(null, s.id, false)} />
                </CardContent></Card>
              ))}
            </div>
          )}
        </section>

        <section>
          {head(pa.maintenance)}
          <Card><CardContent className="p-4"><ProfessionalMaintenance /></CardContent></Card>
        </section>

        <section>
          {head(pa.professionalsList)}
          {nurses.length === 0 ? none : (
            <div className="grid gap-3 lg:grid-cols-2">
              {nurses.map((n) => {
                const p = priv.get(n.id);
                return (
                  <Card key={n.id}><CardContent className="space-y-3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{n.display_name}</p>
                        <p className="text-sm text-muted-foreground">{n.category_id ? catLabel.get(n.category_id) : dict.prof.categoryNotSet}</p>
                      </div>
                      <div className="flex gap-1.5">
                        <StatusBadge status={n.verification_status} label={(dict.enums.verification as Record<string, string>)[n.verification_status]} />
                        {n.suspended_at && <Badge tone="red">{pa.suspendedBadge}</Badge>}
                      </div>
                    </div>
                    {n.suspended_at && n.suspension_reason && <p className="text-xs text-muted-foreground">{n.suspension_reason}</p>}
                    <SuspendControl nurseId={n.id} suspended={!!n.suspended_at} />
                    {p && (p.is_non_lebanese || p.eligibility_status !== 'not_required') && <EligibilityForm nurseId={n.id} current={p.eligibility_status} />}
                  </CardContent></Card>
                );
              })}
            </div>
          )}
        </section>

        <section>
          {head(pa.scopeTitle)}
          <p className="mb-3 text-sm text-muted-foreground">{pa.scopeHelp}</p>
          <div className="space-y-4">
            {cats.filter((c) => c.is_active).map((c) => {
              const mine = rules.filter((r) => r.category_id === c.id);
              const general = mine.find((r) => r.specialization_id === null);
              return (
                <Card key={c.id}>
                  <CardHeader><CardTitle>{catLabel.get(c.id)}</CardTitle></CardHeader>
                  <CardContent className="space-y-4">
                    {general && <ScopeRuleForm rule={general} label={pa.generalRule} />}
                    <details className="rounded-xl border bg-muted/30 p-3">
                      <summary className="cursor-pointer text-sm font-medium">{pa.specificRule} ({mine.length - (general ? 1 : 0)})</summary>
                      <div className="mt-3 space-y-4">
                        {mine.filter((r) => r.specialization_id !== null).map((r) => (
                          <ScopeRuleForm key={r.id} rule={r} label={ref.specName.get(r.specialization_id) ?? String(r.specialization_id)} />
                        ))}
                      </div>
                    </details>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  if (tab === 'audit') {
    const { data } = await supabase.from('audit_log').select('id, actor_id, action, target_type, target_id, created_at').order('id', { ascending: false }).limit(100);
    const list = data ?? [];
    const { data: ap } = list.length ? await supabase.from('profiles').select('id, full_name').in('id', Array.from(new Set(list.map((r) => r.actor_id).filter(Boolean) as string[]))) : { data: [] as any[] };
    const an = new Map((ap ?? []).map((r: any) => [r.id, r.full_name]));
    body = list.length === 0 ? none : (
      <Card><div className="overflow-x-auto"><table className="w-full text-sm">
        <thead><tr className="border-b text-xs text-muted-foreground"><th className="p-3 text-start">{dict.common.date}</th><th className="p-3 text-start">{a.actor}</th><th className="p-3 text-start">{a.action}</th><th className="p-3 text-start">{a.target}</th></tr></thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.id} className="border-b last:border-0">
              <td className="p-3 whitespace-nowrap text-muted-foreground" dir="ltr">{formatDateTime(r.created_at, locale)}</td>
              <td className="p-3">{r.actor_id ? an.get(r.actor_id) ?? '—' : 'system'}</td>
              <td className="p-3 font-mono text-xs" dir="ltr">{r.action}</td>
              <td className="p-3 font-mono text-xs" dir="ltr">{r.target_type ?? ''}{r.target_id ? `:${String(r.target_id).slice(0, 8)}` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table></div></Card>
    );
  }

  return (
    <div>
      <PageHeader title={a.title} subtitle={a.tabs[tab]} />
      {body}
    </div>
  );
}
