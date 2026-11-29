import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Award, Briefcase, CalendarCheck, Clock, GraduationCap, Languages, MapPin, MessageSquare, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Avatar, Stars, VerifiedBadge } from '@/components/common';
import { BookingForm } from '@/components/forms/booking-form';
import { MessageForm, ReportForm } from '@/components/forms/small-forms';
import { createClient } from '@/lib/supabase/server';
import { getSession } from '@/lib/auth';
import { getRefData, placeLabel } from '@/lib/refdata';
import { formatDate, formatUsd } from '@/lib/utils';
import { href, isLocale } from '@/lib/i18n/config';
import { fmt } from '@/lib/i18n/get-dictionary';
import { pageLocale } from '@/lib/page';

type Params = Promise<{ locale: string; id: string }>;
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale) || !isUuid(id)) return {};
  const supabase = await createClient();
  const { data } = await supabase.from('nurse_profiles').select('display_name, headline').eq('id', id).eq('verification_status', 'verified').eq('is_published', true).maybeSingle();
  return data ? { title: data.display_name, description: data.headline ?? undefined } : {};
}

export default async function NurseProfilePage({ params }: { params: Params }) {
  const { locale: rawLocale, id } = await params;
  const { locale, dict } = await pageLocale(Promise.resolve({ locale: rawLocale }));
  if (!isUuid(id)) notFound();
  const t = dict.nurseProfile;

  const supabase = await createClient();
  const [session, ref, nurseRes] = await Promise.all([
    getSession(), getRefData(locale),
    supabase.from('nurse_profiles').select('*').eq('id', id).maybeSingle(),
  ]);
  const nurse = nurseRes.data as any;
  if (!nurse) notFound();

  const [specRes, availRes, reviewRes, certRes, agencyRes, catRes] = await Promise.all([
    supabase.from('nurse_specializations').select('specialization_id').eq('nurse_id', id),
    supabase.from('nurse_availability').select('weekday, start_time, end_time').eq('nurse_id', id).order('weekday').order('start_time'),
    supabase.from('nurse_reviews').select('id, reviewer_name, rating, comment, created_at').eq('nurse_id', id).order('created_at', { ascending: false }).limit(20),
    supabase.from('nurse_certificate_counts').select('approved_count').eq('nurse_id', id).maybeSingle(),
    nurse.agency_id ? supabase.from('agency_profiles').select('agency_name').eq('id', nurse.agency_id).maybeSingle() : Promise.resolve({ data: null }),
    nurse.category_id ? supabase.from('professional_categories').select('name_en, name_ar').eq('id', nurse.category_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const isPublic = nurse.verification_status === 'verified' && nurse.is_published && !nurse.suspended_at;
  const categoryRow = catRes.data as { name_en: string; name_ar: string } | null;
  const categoryLabel = categoryRow ? (locale === 'ar' ? categoryRow.name_ar : categoryRow.name_en) : null;
  const isOwner = !!session && (nurse.user_id === session.userId || nurse.agency_id === session.userId);
  const role = session?.profile.role;
  const specs = (specRes.data ?? []).map((s: any) => ref.specName.get(s.specialization_id)).filter(Boolean) as string[];
  const reviews = (reviewRes.data ?? []) as any[];
  const certCount = (certRes.data as any)?.approved_count ?? 0;
  const agencyName = (agencyRes.data as any)?.agency_name as string | undefined;
  const recipientId = (nurse.user_id ?? nurse.agency_id) as string | null;
  const canBook = !!session && !isOwner && (role === 'patient' || role === 'agency') && isPublic;
  const rates = { hourly: nurse.hourly_rate_usd as number | null, shift: nurse.shift_rate_usd as number | null, daily: nurse.daily_rate_usd as number | null };

  const byDay = new Map<number, string[]>();
  (availRes.data ?? []).forEach((a: any) => byDay.set(a.weekday, [...(byDay.get(a.weekday) ?? []), `${String(a.start_time).slice(0, 5)}–${String(a.end_time).slice(0, 5)}`]));
  const loginHref = `${href(locale, '/login')}?next=${encodeURIComponent(href(locale, `/nurses/${id}`))}`;

  return (
    <div className="container py-8 lg:py-10">
      {!isPublic && <Alert tone="warning" className="mb-6">{dict.dash.nurse.profileHidden}</Alert>}
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
              <Avatar name={nurse.display_name} src={nurse.avatar_url} size={96} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold">{nurse.display_name}</h1>
                  {nurse.verification_status === 'verified' && <VerifiedBadge label={dict.common.verified} />}
                </div>
                {categoryLabel && <p className="mt-1 text-sm font-semibold text-primary">{categoryLabel}</p>}
                {nurse.verification_status === 'verified' && nurse.verified_at && (
                  <p className="mt-1 text-xs text-muted-foreground">{dict.prof.verifiedOn.replace('{date}', formatDate(nurse.verified_at, locale))}</p>
                )}
                {nurse.headline && <p className="mt-1 text-muted-foreground">{nurse.headline}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
                  <Stars rating={Number(nurse.rating_avg)} count={nurse.rating_count || undefined} noRatingLabel={t.notRated} size="md" />
                  <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" />{placeLabel(ref, nurse.governorate_id, nurse.city_id) || '—'}</span>
                  <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" />{fmt(dict.common.years, { n: nurse.years_experience })} · {t.yearsExperience}</span>
                  <span className="flex items-center gap-1.5"><Briefcase className="h-4 w-4" />{nurse.completed_bookings} {t.completedJobs}</span>
                </div>
                {agencyName && <p className="mt-2 text-sm">{fmt(t.agencyManaged, { agency: agencyName })}</p>}
                {certCount > 0 && (
                  <p className="mt-3 inline-flex items-center gap-2 rounded-lg bg-teal-50 px-3 py-1.5 text-sm text-teal-800"><ShieldCheck className="h-4 w-4" />{t.verifiedLicense} ({certCount})</p>
                )}
                {nurse.verification_status === 'verified' && <p className="mt-3 text-xs text-muted-foreground">{dict.prof.disclaimer}</p>}
              </div>
            </div>
          </Card>

          {nurse.bio && (
            <Card><CardHeader><CardTitle>{t.about}</CardTitle></CardHeader><CardContent><p className="whitespace-pre-line leading-relaxed text-muted-foreground">{nurse.bio}</p></CardContent></Card>
          )}

          <Card>
            <CardHeader><CardTitle>{t.specialties}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">{specs.length ? specs.map((s) => <Badge key={s} tone="teal">{s}</Badge>) : <span className="text-sm text-muted-foreground">—</span>}</div>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {nurse.languages?.length > 0 && <div className="flex items-start gap-2"><Languages className="mt-0.5 h-4 w-4 text-brand-600" /><div><dt className="text-muted-foreground">{t.languages}</dt><dd className="font-medium">{(nurse.languages as string[]).join(' · ')}</dd></div></div>}
                {nurse.education && <div className="flex items-start gap-2"><GraduationCap className="mt-0.5 h-4 w-4 text-brand-600" /><div><dt className="text-muted-foreground">{t.education}</dt><dd className="font-medium">{nurse.education}</dd></div></div>}
              </dl>
            </CardContent>
          </Card>

          <div className="grid gap-6 sm:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>{t.rates}</CardTitle></CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  {([['daily', dict.nurses.perDay, rates.daily], ['shift', dict.nurses.perShift, rates.shift], ['hourly', dict.nurses.perHour, rates.hourly]] as const).map(([k, label, v]) => (
                    <li key={k} className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2"><span className="text-muted-foreground">{label}</span><strong dir="ltr">{formatUsd(v)}</strong></li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>{t.availability}</CardTitle></CardHeader>
              <CardContent>
                {byDay.size === 0 ? <p className="text-sm text-muted-foreground">—</p> : (
                  <ul className="space-y-1.5 text-sm">
                    {Array.from(byDay.entries()).map(([d, wins]) => (
                      <li key={d} className="flex justify-between gap-3"><span className="text-muted-foreground">{dict.enums.weekdays[d]}</span><span className="font-medium" dir="ltr">{wins.join(', ')}</span></li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>{t.reviews} {reviews.length > 0 && <span className="text-muted-foreground">({nurse.rating_count})</span>}</CardTitle></CardHeader>
            <CardContent>
              {reviews.length === 0 ? <p className="text-sm text-muted-foreground">{t.noReviews}</p> : (
                <ul className="divide-y">
                  {reviews.map((r) => (
                    <li key={r.id} className="py-4 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-3"><span className="font-medium">{r.reviewer_name}</span><span className="text-xs text-muted-foreground">{formatDate(r.created_at, locale)}</span></div>
                      <Stars rating={r.rating} />
                      {r.comment && <p className="mt-1.5 text-sm text-muted-foreground">{r.comment}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* booking column */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card className="shadow-lift">
            <CardHeader><CardTitle className="flex items-center gap-2"><CalendarCheck className="h-5 w-5 text-brand-600" />{t.bookTitle}</CardTitle><p className="text-sm text-muted-foreground">{t.bookSubtitle}</p></CardHeader>
            <CardContent>
              {isOwner ? <Alert tone="info">{t.ownProfile}</Alert>
                : !isPublic ? <Alert tone="warning">{t.notAccepting}</Alert>
                : !session ? (
                  <div className="space-y-3">
                    <Link href={loginHref} className={buttonVariants({ className: 'w-full', size: 'lg' })}>{t.loginToBook}</Link>
                    <Link href={`${href(locale, '/register')}?role=patient`} className={buttonVariants({ variant: 'outline', className: 'w-full' })}>{t.registerPatient}</Link>
                  </div>
                ) : !canBook ? <Alert tone="info">{t.onlyPatients}</Alert>
                : !nurse.accepting_bookings ? <Alert tone="warning">{t.notAccepting}</Alert>
                : <BookingForm nurseId={id} rates={rates} />}
            </CardContent>
          </Card>

          {canBook && recipientId && (
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><MessageSquare className="h-5 w-5 text-teal-600" />{t.sendMessage}</CardTitle></CardHeader>
              <CardContent><MessageForm recipientId={recipientId} /></CardContent>
            </Card>
          )}

          {session && !isOwner && <div className="flex justify-center"><ReportForm targetType="nurse" targetId={id} /></div>}
        </aside>
      </div>
      <p className="mt-8 flex items-center gap-2 text-xs text-muted-foreground"><Award className="h-4 w-4" />{t.verifiedBy}</p>
    </div>
  );
}
