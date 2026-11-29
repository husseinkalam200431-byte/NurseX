'use client';

import { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { Input, Select, Textarea, Field } from '@/components/ui/form-controls';
import { StatusBadge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { ActionButton, ActionForm, ResultMessage, SubmitButton } from '@/components/action-controls';
import { LocationSelect } from '@/components/location-select';
import { useDict, useLocale } from '@/components/dictionary-provider';
import { addAvailabilityAction, deleteCertificateAction, removeAvailabilityAction, saveNurseProfileAction, setNurseFlagAction, uploadAvatarAction, uploadCertificateAction } from '@/actions/nurse';
import { zResolver } from '@/lib/form';
import { nurseProfileSchema } from '@/lib/validation';
import { errorText, validationText, type ActionResult } from '@/lib/action';
import { cn, formatDate } from '@/lib/utils';
import type { RefCity, RefItem } from '@/lib/refdata';

type ProfileValues = {
  display_name: string; headline: string; bio: string; gender: '' | 'female' | 'male'; years_experience: string; education: string; license_number: string;
  languages: string; governorate_id: string; city_id: string; hourly_rate_usd: string; shift_rate_usd: string; daily_rate_usd: string;
};

export function NurseProfileForm({ nurseId, defaults, specIds, allSpecs, governorates, cities }: {
  nurseId: string; defaults: ProfileValues; specIds: number[]; allSpecs: RefItem[]; governorates: RefItem[]; cities: RefCity[];
}) {
  const dict = useDict();
  const t = dict.dash.nurse;
  const [result, setResult] = useState<ActionResult | null>(null);
  const [specs, setSpecs] = useState<Set<number>>(new Set(specIds));
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm<ProfileValues>({ resolver: zResolver<ProfileValues>(nurseProfileSchema), defaultValues: defaults });
  const fe = (e?: { message?: unknown }) => (e?.message ? validationText(dict, String(e.message)) : undefined);

  return (
    <form noValidate className="space-y-5" onSubmit={handleSubmit(async (v) => setResult(await saveNurseProfileAction(nurseId, Array.from(specs), v)))}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.displayName} error={fe(errors.display_name)} required htmlFor="display_name"><Input id="display_name" maxLength={120} aria-invalid={!!errors.display_name} {...register('display_name')} /></Field>
        <Field label={t.genderLabel} htmlFor="gender">
          <Select id="gender" {...register('gender')}><option value="">—</option><option value="female">{dict.enums.gender.female}</option><option value="male">{dict.enums.gender.male}</option></Select>
        </Field>
      </div>
      <Field label={t.headline} error={fe(errors.headline)} htmlFor="headline"><Input id="headline" maxLength={160} placeholder={t.headlinePh} {...register('headline')} /></Field>
      <Field label={t.bio} error={fe(errors.bio)} htmlFor="bio"><Textarea id="bio" rows={5} maxLength={3000} {...register('bio')} /></Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t.yearsExp} error={fe(errors.years_experience)} htmlFor="years_experience"><Input id="years_experience" type="number" min={0} max={60} dir="ltr" {...register('years_experience')} /></Field>
        <Field label={t.languagesLabel} className="sm:col-span-2" htmlFor="languages"><Input id="languages" placeholder={dict.a11y.languagesPlaceholder} {...register('languages')} /></Field>
      </div>
      <Field label={t.educationLabel} htmlFor="education"><Input id="education" maxLength={500} {...register('education')} /></Field>
      <Field label={t.licenseNumber} htmlFor="license_number"><Input id="license_number" maxLength={60} dir="ltr" {...register('license_number')} /></Field>
      <LocationSelect governorates={governorates} cities={cities} defaultGov={defaults.governorate_id} defaultCity={defaults.city_id}
        onChange={(g, c) => { setValue('governorate_id', g); setValue('city_id', c); }} />

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t.pricing}</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t.dailyRate} error={fe(errors.daily_rate_usd)} htmlFor="daily_rate_usd"><Input id="daily_rate_usd" type="number" min={0} step="0.5" dir="ltr" {...register('daily_rate_usd')} /></Field>
          <Field label={t.shiftRate} error={fe(errors.shift_rate_usd)} htmlFor="shift_rate_usd"><Input id="shift_rate_usd" type="number" min={0} step="0.5" dir="ltr" {...register('shift_rate_usd')} /></Field>
          <Field label={t.hourly} error={fe(errors.hourly_rate_usd)} htmlFor="hourly_rate_usd"><Input id="hourly_rate_usd" type="number" min={0} step="0.5" dir="ltr" {...register('hourly_rate_usd')} /></Field>
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t.specialties}</legend>
        <div className="flex flex-wrap gap-2">
          {allSpecs.map((s) => {
            const on = specs.has(s.id);
            return (
              <button key={s.id} type="button" aria-pressed={on}
                onClick={() => setSpecs((prev) => { const n = new Set(prev); if (n.has(s.id)) n.delete(s.id); else if (n.size < 12) n.add(s.id); return n; })}
                className={cn('rounded-full border px-3 py-1.5 text-sm transition-colors', on ? 'border-teal-500 bg-teal-50 font-medium text-teal-800' : 'hover:bg-muted')}>
                {s.name}
              </button>
            );
          })}
        </div>
      </fieldset>

      <ResultMessage result={result} success={t.saved} />
      <SubmitButton pending={isSubmitting}>{dict.common.saveChanges}</SubmitButton>
    </form>
  );
}

/** Two on/off switches: visible in search · accepting bookings. */
export function FlagSwitches({ nurseId, published, accepting }: { nurseId: string; published: boolean; accepting: boolean }) {
  const dict = useDict();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const toggle = (flag: 'is_published' | 'accepting_bookings', value: boolean) => {
    setError(null);
    start(async () => {
      const r = await setNurseFlagAction(nurseId, flag, value);
      if (!r.ok) setError(errorText(dict, r.code)); else router.refresh();
    });
  };
  const sw = (label: string, on: boolean, flag: 'is_published' | 'accepting_bookings') => (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border bg-card px-4 py-3">
      <span className="text-sm font-medium">{label}</span>
      <button type="button" role="switch" aria-checked={on} disabled={pending} onClick={() => toggle(flag, !on)}
        className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60', on ? 'bg-teal-500' : 'bg-slate-300')}>
        <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', on ? 'start-[1.375rem]' : 'start-0.5')} />
      </button>
    </label>
  );
  return (
    <div className="space-y-2">
      {sw(dict.dash.nurse.publishProfile, published, 'is_published')}
      {sw(dict.dash.nurse.acceptingBookings, accepting, 'accepting_bookings')}
      {error && <p role="alert" className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}

export interface CertView { id: string; kind: string; title: string; issuer: string | null; issued_on: string | null; expires_on: string | null; status: string; review_note: string | null; url: string | null }

export function CertificateManager({ nurseId, certs }: { nurseId: string; certs: CertView[] }) {
  const dict = useDict();
  const locale = useLocale();
  const t = dict.dash.nurse;
  return (
    <div className="space-y-5">
      {certs.length === 0 ? <p className="text-sm text-muted-foreground">{t.noCertificates}</p> : (
        <ul className="space-y-2">
          {certs.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{c.title}</p>
                <p className="text-xs text-muted-foreground">
                  {(dict.enums.certificateKind as Record<string, string>)[c.kind]}{c.issuer ? ` · ${c.issuer}` : ''}{c.expires_on ? ` · ${dict.dash.nurse.expiresOn}: ${formatDate(c.expires_on, locale)}` : ''}
                </p>
                {c.status === 'rejected' && c.review_note && <p className="mt-1 text-xs text-destructive">{t.reviewNote}: {c.review_note}</p>}
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={c.status} label={(dict.enums.certificateStatus as Record<string, string>)[c.status]} />
                {c.url && <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-primary hover:underline">{dict.common.downloadFile}</a>}
                {c.status !== 'approved' && <ActionButton action={deleteCertificateAction.bind(null, c.id)} size="icon" variant="ghost" confirm aria-label={dict.common.delete}><Trash2 className="h-4 w-4 text-destructive" /></ActionButton>}
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="rounded-xl border bg-muted/40 p-4">
        <h4 className="mb-3 font-semibold">{t.uploadCertificate}</h4>
        <ActionForm action={uploadCertificateAction.bind(null, nurseId)} submitLabel={t.uploadCertificate} resetOnSuccess successMessage={dict.common.saved}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t.certKind} htmlFor="kind"><Select id="kind" name="kind" defaultValue="mph_permit">{Object.entries(dict.enums.certificateKind).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label={t.certTitle} required htmlFor="title"><Input id="title" name="title" required minLength={2} maxLength={160} /></Field>
            <Field label={t.issuer} htmlFor="issuer"><Input id="issuer" name="issuer" maxLength={160} /></Field>
            <Field label={dict.prof.documentNumber} htmlFor="document_number"><Input id="document_number" name="document_number" maxLength={80} dir="ltr" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t.issuedOn} htmlFor="issued_on"><Input id="issued_on" name="issued_on" type="date" dir="ltr" /></Field>
              <Field label={t.expiresOn} htmlFor="expires_on"><Input id="expires_on" name="expires_on" type="date" dir="ltr" /></Field>
            </div>
          </div>
          <Field label={t.file} required htmlFor="file">
            <Input id="file" name="file" type="file" required accept="application/pdf,image/jpeg,image/png,image/webp" className="h-auto py-2 file:me-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1 file:text-sm file:font-medium file:text-brand-700" />
          </Field>
        </ActionForm>
      </div>
    </div>
  );
}

export function AvailabilityManager({ nurseId, windows }: { nurseId: string; windows: { id: string; weekday: number; start_time: string; end_time: string }[] }) {
  const dict = useDict();
  const t = dict.dash.nurse;
  return (
    <div className="space-y-4">
      {windows.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {windows.map((w) => (
            <li key={w.id} className="flex items-center justify-between rounded-lg border bg-card px-3 py-2 text-sm">
              <span><strong>{dict.enums.weekdays[w.weekday]}</strong> <span className="text-muted-foreground" dir="ltr">{w.start_time.slice(0, 5)}–{w.end_time.slice(0, 5)}</span></span>
              <ActionButton action={removeAvailabilityAction.bind(null, w.id)} size="icon" variant="ghost" aria-label={dict.common.remove}><Trash2 className="h-4 w-4 text-destructive" /></ActionButton>
            </li>
          ))}
        </ul>
      )}
      <ActionForm action={addAvailabilityAction.bind(null, nurseId)} submitLabel={t.addWindow} className="flex flex-wrap items-end gap-3" submitVariant="secondary">
        <Field label={dict.dash.nurse.availability} htmlFor="weekday"><Select id="weekday" name="weekday" defaultValue="1">{dict.enums.weekdays.map((d, i) => <option key={d} value={i}>{d}</option>)}</Select></Field>
        <Field label={t.from} htmlFor="start_time"><Input id="start_time" name="start_time" type="time" defaultValue="08:00" dir="ltr" required /></Field>
        <Field label={t.to} htmlFor="end_time"><Input id="end_time" name="end_time" type="time" defaultValue="20:00" dir="ltr" required /></Field>
      </ActionForm>
    </div>
  );
}

export function AvatarUpload({ target, label }: { target: { kind: 'nurse' | 'agency'; id: string }; label?: string }) {
  const dict = useDict();
  return (
    <ActionForm action={uploadAvatarAction.bind(null, target)} submitLabel={label ?? dict.dash.nurse.uploadPhoto} submitVariant="outline" resetOnSuccess successMessage={dict.common.saved} className="space-y-2">
      <Input name="file" type="file" required accept="image/jpeg,image/png,image/webp" aria-label={label ?? dict.dash.nurse.photo} className="h-auto py-2 file:me-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1 file:text-sm file:font-medium file:text-brand-700" />
      <p className="text-xs text-muted-foreground">{dict.dash.nurse.photoHint}</p>
    </ActionForm>
  );
}

export function VerificationNotice({ status, note }: { status: string; note?: string | null }) {
  const dict = useDict();
  if (status === 'rejected') return <Alert tone="error">{dict.dash.nurse.reviewNote}: {note || (dict.enums.verification as Record<string, string>).rejected}</Alert>;
  if (status === 'pending') return <Alert tone="info">{(dict.enums.verification as Record<string, string>).pending}</Alert>;
  return null;
}
