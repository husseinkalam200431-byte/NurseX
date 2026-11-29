import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { ActionButton } from '@/components/action-controls';
import { Avatar } from '@/components/common';
import { AvailabilityManager, AvatarUpload, CertificateManager, FlagSwitches, NurseProfileForm, VerificationNotice } from '@/components/dashboard/nurse-forms';
import { BlockerList, CategoryForm, DocumentChecklist, EligibilityControl, SupervisionManager, type ChecklistRow, type SupervisionRow } from '@/components/dashboard/professional-forms';
import { requestNurseVerificationAction } from '@/actions/nurse';
import { createClient } from '@/lib/supabase/server';
import { getRefData } from '@/lib/refdata';
import type { Dictionary } from '@/lib/i18n/get-dictionary';
import type { Locale } from '@/lib/i18n/config';

export async function profileCompleteness(supabase: Awaited<ReturnType<typeof createClient>>, nurse: any): Promise<number> {
  const [specs, avail, certs] = await Promise.all([
    supabase.from('nurse_specializations').select('specialization_id', { count: 'exact', head: true }).eq('nurse_id', nurse.id),
    supabase.from('nurse_availability').select('id', { count: 'exact', head: true }).eq('nurse_id', nurse.id),
    supabase.from('certificates').select('id', { count: 'exact', head: true }).eq('nurse_id', nurse.id),
  ]);
  const checks = [
    !!nurse.headline, !!nurse.bio, !!nurse.gender, !!nurse.governorate_id, !!nurse.avatar_url,
    nurse.hourly_rate_usd != null || nurse.shift_rate_usd != null || nurse.daily_rate_usd != null,
    (specs.count ?? 0) > 0, (avail.count ?? 0) > 0, (certs.count ?? 0) > 0, !!nurse.education,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

/**
 * Full profile management for ONE nurse profile. Used by the nurse's own dashboard and by agencies for the nurses they manage.
 * Every read and write is checked by Row Level Security, so passing someone else's id simply returns nothing.
 */
export async function NurseWorkspace({ nurseId, ownerKind, dict, locale }: { nurseId: string; ownerKind: 'nurse' | 'agency'; dict: Dictionary; locale: Locale }) {
  const supabase = await createClient();
  const ref = await getRefData(locale);
  const t = dict.dash.nurse;

  const { data: nurse } = await supabase.from('nurse_profiles').select('*').eq('id', nurseId).maybeSingle();
  if (!nurse) return <Alert tone="error">{dict.errors.notFound}</Alert>;

  const [specRes, availRes, certRes, privRes, catRes, checklistRes, blockersRes, supRes] = await Promise.all([
    supabase.from('nurse_specializations').select('specialization_id').eq('nurse_id', nurseId),
    supabase.from('nurse_availability').select('id, weekday, start_time, end_time').eq('nurse_id', nurseId).order('weekday').order('start_time'),
    supabase.from('certificates').select('*').eq('nurse_id', nurseId).order('created_at', { ascending: false }),
    supabase.from('nurse_private').select('license_number, is_non_lebanese, eligibility_status').eq('nurse_id', nurseId).maybeSingle(),
    supabase.from('professional_categories').select('id, name_en, name_ar, supervision_required, is_active').order('sort_order'),
    supabase.rpc('nurse_document_checklist', { p_nurse: nurseId }),
    supabase.rpc('nurse_verification_blockers', { p_nurse: nurseId }),
    supabase.from('supervision_arrangements').select('id, supervisor_type, supervisor_name, starts_on, ends_on, status, review_note').eq('nurse_id', nurseId).order('created_at', { ascending: false }),
  ]);
  const categories = ((catRes.data ?? []) as any[]);
  const catName = (c: any) => (locale === 'ar' ? c.name_ar : c.name_en);
  const currentCat = categories.find((c) => c.id === nurse.category_id) ?? null;
  const checklist = ((checklistRes.data ?? []) as ChecklistRow[]);
  const blockers = ((blockersRes.data ?? []) as string[]);
  const supervisionRows = ((supRes.data ?? []) as SupervisionRow[]);
  const privInfo = (privRes.data ?? {}) as { is_non_lebanese?: boolean; eligibility_status?: string };
  const p = dict.prof;

  // Short-lived signed links: certificate files live in a private bucket
  const certs = await Promise.all(((certRes.data ?? []) as any[]).map(async (c) => {
    const { data } = await supabase.storage.from('certificates').createSignedUrl(c.file_path, 3600);
    return { id: c.id, kind: c.kind, title: c.title, issuer: c.issuer, issued_on: c.issued_on, expires_on: c.expires_on, status: c.status, review_note: c.review_note, url: data?.signedUrl ?? null };
  }));

  const completeness = await profileCompleteness(supabase, nurse);
  const status = nurse.verification_status as string;
  const canRequest = status === 'unverified' || status === 'rejected';

  const defaults = {
    display_name: nurse.display_name ?? '', headline: nurse.headline ?? '', bio: nurse.bio ?? '', gender: (nurse.gender ?? '') as '' | 'female' | 'male',
    years_experience: String(nurse.years_experience ?? 0), education: nurse.education ?? '', license_number: (privRes.data as any)?.license_number ?? '',
    languages: (nurse.languages ?? []).join(', '), governorate_id: nurse.governorate_id ? String(nurse.governorate_id) : '', city_id: nurse.city_id ? String(nurse.city_id) : '',
    hourly_rate_usd: nurse.hourly_rate_usd != null ? String(nurse.hourly_rate_usd) : '', shift_rate_usd: nurse.shift_rate_usd != null ? String(nurse.shift_rate_usd) : '',
    daily_rate_usd: nurse.daily_rate_usd != null ? String(nurse.daily_rate_usd) : '',
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader><CardTitle>{t.verificationTitle}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={status} label={(dict.enums.verification as Record<string, string>)[status]} />
              <span className="text-sm text-muted-foreground">{status === 'verified' ? (nurse.is_published ? t.profileLive : t.profileHidden) : t.verificationHelp}</span>
            </div>
            <VerificationNotice status={status} note={nurse.verification_note} />
            {status === 'pending' && nurse.verification_note && <Alert tone="warning">{nurse.verification_note}</Alert>}
            {nurse.suspended_at && <Alert tone="error"><strong>{p.suspendedTitle}.</strong> {p.suspendedText.replace('{reason}', nurse.suspension_reason ?? '')}</Alert>}
            {canRequest && <ActionButton action={requestNurseVerificationAction.bind(null, nurseId)} variant="teal">{t.submitForReview}</ActionButton>}
            <div>
              <div className="mb-1 flex justify-between text-xs"><span className="text-muted-foreground">{t.completion}</span><strong>{completeness}%</strong></div>
              <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={completeness} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-teal-500 transition-all" style={{ width: `${completeness}%` }} />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-4 pt-5">
            <div className="flex items-center gap-4"><Avatar name={nurse.display_name} src={nurse.avatar_url} size={64} /><div className="min-w-0"><p className="truncate font-semibold">{nurse.display_name}</p><p className="text-xs text-muted-foreground">{t.photo}</p></div></div>
            <AvatarUpload target={{ kind: 'nurse', id: nurseId }} />
            <FlagSwitches nurseId={nurseId} published={nurse.is_published} accepting={nurse.accepting_bookings} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>{ownerKind === 'agency' ? dict.dash.agency.editNurse : t.profileEditor}</CardTitle></CardHeader>
        <CardContent>
          <NurseProfileForm nurseId={nurseId} defaults={defaults} specIds={(specRes.data ?? []).map((s: any) => s.specialization_id)}
            allSpecs={ref.specializations} governorates={ref.governorates} cities={ref.cities} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{p.categoryTitle}</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          <CategoryForm nurseId={nurseId} categories={categories.filter((c) => c.is_active).map((c) => ({ id: c.id, name: catName(c) }))}
            current={nurse.category_id ?? null} verified={status === 'verified'} />
          <BlockerList blockers={blockers} />
          <DocumentChecklist rows={checklist} />
          <EligibilityControl nurseId={nurseId} isNonLebanese={!!privInfo.is_non_lebanese} status={privInfo.eligibility_status ?? 'not_required'} />
          <p className="text-xs text-muted-foreground">{p.disclaimer}</p>
        </CardContent>
      </Card>

      {(currentCat?.supervision_required || supervisionRows.length > 0) && (
        <Card>
          <CardHeader><CardTitle>{p.supervisionTitle}</CardTitle></CardHeader>
          <CardContent><SupervisionManager nurseId={nurseId} rows={supervisionRows} required={!!currentCat?.supervision_required} /></CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>{t.certificates}</CardTitle></CardHeader>
        <CardContent><CertificateManager nurseId={nurseId} certs={certs} /></CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t.availability}</CardTitle></CardHeader>
        <CardContent><AvailabilityManager nurseId={nurseId} windows={(availRes.data ?? []) as any[]} /></CardContent>
      </Card>
    </div>
  );
}
