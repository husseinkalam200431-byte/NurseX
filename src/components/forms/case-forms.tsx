'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { Lock, Globe } from 'lucide-react';
import { Input, Select, Textarea, Field } from '@/components/ui/form-controls';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { SubmitButton, ResultMessage } from '@/components/action-controls';
import { LocationSelect } from '@/components/location-select';
import { useDict, useLocale } from '@/components/dictionary-provider';
import { applyToCaseAction, createCaseAction, updateCaseAction } from '@/actions/cases';
import { zResolver } from '@/lib/form';
import { applySchema, caseEditSchema, caseSchema, type ApplyValues, type CaseValues } from '@/lib/validation';
import { validationText, type ActionResult } from '@/lib/action';
import { addDays, todayBeirut } from '@/lib/utils';
import { href } from '@/lib/i18n/config';
import type { RefCity, RefItem } from '@/lib/refdata';

export function CaseRequestForm({ governorates, cities, specializations, defaultPhone, caseId, initial }: {
  governorates: RefItem[]; cities: RefCity[]; specializations: RefItem[]; defaultPhone?: string;
  /** When set, the form edits this case instead of creating a new one (`initial` holds its current values). */
  caseId?: string; initial?: CaseValues;
}) {
  const dict = useDict();
  const locale = useLocale();
  const t = dict.request;
  const [result, setResult] = useState<ActionResult<{ id: string; status: string }> | null>(null);
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm<CaseValues>({
    resolver: zResolver<CaseValues>(caseId ? caseEditSchema : caseSchema),
    defaultValues: initial ?? {
      title: '', care_summary: '', specialization_id: '', patient_age_group: '', patient_gender: '', governorate_id: '', city_id: '',
      start_date: addDays(todayBeirut(), 1), duration_days: '1', shift: 'day', hours_per_day: '', budget_min_usd: '', budget_max_usd: '',
      price_unit: 'day', preferred_gender: 'any', patient_name: '', patient_age: '', condition: '', care_needs: '', medical_notes: '', address: '', contact_phone: defaultPhone ?? '',
    },
  });
  const fe = (e?: { message?: unknown }) => (e?.message ? validationText(dict, String(e.message)) : undefined);

  if (result?.ok && result.data) {
    return (
      <Card className="p-8 text-center">
        <h2 className="text-2xl font-bold">{caseId ? t.editSuccessTitle : t.successTitle}</h2>
        <p className="mx-auto mt-2 max-w-md text-muted-foreground">{caseId ? (result.data.status === 'open' ? t.editSuccessOpen : t.editSuccessReview) : (result.data.status === 'open' ? t.successOpen : t.successPending)}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href={href(locale, `/dashboard/cases/${result.data.id}`)} className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">{t.viewMyCases}</Link>
        </div>
      </Card>
    );
  }

  return (
    <form noValidate className="space-y-6" onSubmit={handleSubmit(async (v) => setResult(caseId ? await updateCaseAction(caseId, v) : await createCaseAction(v)))}>
      <Card className="space-y-4 p-5 sm:p-6">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Globe className="h-5 w-5 text-brand-600" />{t.publicSection}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t.publicHint}</p>
        </div>
        <Field label={t.caseTitle} error={fe(errors.title)} required htmlFor="title"><Input id="title" maxLength={140} placeholder={t.caseTitlePh} aria-invalid={!!errors.title} {...register('title')} /></Field>
        <Field label={t.summary} error={fe(errors.care_summary)} required htmlFor="care_summary"><Textarea id="care_summary" rows={4} maxLength={1200} placeholder={t.summaryPh} aria-invalid={!!errors.care_summary} {...register('care_summary')} /></Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t.specialty} htmlFor="specialization_id">
            <Select id="specialization_id" {...register('specialization_id')}><option value="">—</option>{specializations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          </Field>
          <Field label={t.ageGroup} htmlFor="patient_age_group">
            <Select id="patient_age_group" {...register('patient_age_group')}><option value="">—</option>{Object.entries(dict.enums.ageGroup).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
          </Field>
          <Field label={t.patientGender} htmlFor="patient_gender">
            <Select id="patient_gender" {...register('patient_gender')}><option value="">—</option>{Object.entries(dict.enums.gender).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
          </Field>
        </div>
        <LocationSelect governorates={governorates} cities={cities} required defaultGov={initial?.governorate_id} defaultCity={initial?.city_id} errors={{ gov: fe(errors.governorate_id) }}
          onChange={(g, c) => { setValue('governorate_id', g, { shouldValidate: true }); setValue('city_id', c); }} />
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label={t.startDate} error={fe(errors.start_date)} required htmlFor="start_date"><Input id="start_date" type="date" dir="ltr" min={caseId ? undefined : todayBeirut()} aria-invalid={!!errors.start_date} {...register('start_date')} /></Field>
          <Field label={t.durationDays} error={fe(errors.duration_days)} required htmlFor="duration_days"><Input id="duration_days" type="number" min={1} max={365} dir="ltr" aria-invalid={!!errors.duration_days} {...register('duration_days')} /></Field>
          <Field label={t.shift} htmlFor="shift"><Select id="shift" {...register('shift')}>{Object.entries(dict.enums.shift).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label={t.hoursPerDay} error={fe(errors.hours_per_day)} htmlFor="hours_per_day"><Input id="hours_per_day" type="number" min={1} max={24} dir="ltr" {...register('hours_per_day')} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label={t.budgetMin} error={fe(errors.budget_min_usd)} htmlFor="budget_min_usd"><Input id="budget_min_usd" type="number" min={0} step="0.5" dir="ltr" {...register('budget_min_usd')} /></Field>
          <Field label={t.budgetMax} error={fe(errors.budget_max_usd)} htmlFor="budget_max_usd"><Input id="budget_max_usd" type="number" min={0} step="0.5" dir="ltr" {...register('budget_max_usd')} /></Field>
          <Field label={t.priceUnit} htmlFor="price_unit"><Select id="price_unit" {...register('price_unit')}>{Object.entries(dict.enums.priceUnitLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label={t.preferredGender} htmlFor="preferred_gender"><Select id="preferred_gender" {...register('preferred_gender')}>{Object.entries(dict.enums.genderPref).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        </div>
      </Card>

      <Card className="space-y-4 border-teal-200 bg-teal-50/40 p-5 sm:p-6">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Lock className="h-5 w-5 text-teal-600" />{t.privateSection}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t.privateHint}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr_2fr]">
          <Field label={t.patientName} htmlFor="patient_name"><Input id="patient_name" maxLength={120} {...register('patient_name')} /></Field>
          <Field label={t.patientAge} error={fe(errors.patient_age)} htmlFor="patient_age"><Input id="patient_age" type="number" min={0} max={120} dir="ltr" {...register('patient_age')} /></Field>
          <Field label={t.contactPhone} error={fe(errors.contact_phone)} htmlFor="contact_phone"><Input id="contact_phone" type="tel" dir="ltr" placeholder="+961 71 123 456" {...register('contact_phone')} /></Field>
        </div>
        <Field label={t.condition} htmlFor="condition"><Textarea id="condition" rows={2} maxLength={2000} {...register('condition')} /></Field>
        <Field label={t.careNeeds} htmlFor="care_needs"><Textarea id="care_needs" rows={2} maxLength={2000} {...register('care_needs')} /></Field>
        <Field label={t.medicalNotes} htmlFor="medical_notes"><Textarea id="medical_notes" rows={2} maxLength={4000} {...register('medical_notes')} /></Field>
        <Field label={t.address} htmlFor="address"><Input id="address" maxLength={500} {...register('address')} /></Field>
      </Card>

      <ResultMessage result={result} />
      <SubmitButton pending={isSubmitting} size="lg" className="w-full sm:w-auto">{caseId ? t.editSave : t.submit}</SubmitButton>
    </form>
  );
}

export function ApplyForm({ caseId, nurses, defaultUnit }: { caseId: string; nurses: { id: string; name: string }[]; defaultUnit: 'hour' | 'shift' | 'day' | 'total' }) {
  const dict = useDict();
  const t = dict.cases;
  const [result, setResult] = useState<ActionResult | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<ApplyValues>({
    resolver: zResolver<ApplyValues>(applySchema),
    defaultValues: { case_id: caseId, nurse_id: nurses[0]?.id ?? '', message: '', proposed_rate_usd: '', proposed_unit: defaultUnit },
  });
  const fe = (e?: { message?: unknown }) => (e?.message ? validationText(dict, String(e.message)) : undefined);
  if (result?.ok) return <Alert tone="success">{t.applicationSent}</Alert>;

  return (
    <form noValidate className="space-y-3" onSubmit={handleSubmit(async (v) => setResult(await applyToCaseAction(v)))}>
      <input type="hidden" {...register('case_id')} />
      {nurses.length > 1 ? (
        <Field label={t.applyAs} htmlFor="nurse_id"><Select id="nurse_id" {...register('nurse_id')}>{nurses.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</Select></Field>
      ) : <input type="hidden" {...register('nurse_id')} />}
      <Field label={t.yourMessage} error={fe(errors.message)} htmlFor="message"><Textarea id="message" rows={4} maxLength={1500} placeholder={t.messagePlaceholder} {...register('message')} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t.proposedRate} error={fe(errors.proposed_rate_usd)} htmlFor="proposed_rate_usd"><Input id="proposed_rate_usd" type="number" min={0} step="0.5" dir="ltr" {...register('proposed_rate_usd')} /></Field>
        <Field label={dict.request.priceUnit} htmlFor="proposed_unit"><Select id="proposed_unit" {...register('proposed_unit')}>{Object.entries(dict.enums.priceUnitLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
      </div>
      <ResultMessage result={result} />
      <SubmitButton pending={isSubmitting} className="w-full" size="lg">{t.apply}</SubmitButton>
    </form>
  );
}
