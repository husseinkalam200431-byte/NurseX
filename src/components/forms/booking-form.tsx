'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { Input, Select, Textarea, Field } from '@/components/ui/form-controls';
import { Alert } from '@/components/ui/alert';
import { SubmitButton, ResultMessage } from '@/components/action-controls';
import { useDict, useLocale } from '@/components/dictionary-provider';
import { createBookingAction } from '@/actions/shared';
import { zResolver } from '@/lib/form';
import { bookingSchema, type BookingValues } from '@/lib/validation';
import { validationText, type ActionResult } from '@/lib/action';
import { daysBetween, formatUsd, todayBeirut, addDays } from '@/lib/utils';
import { href } from '@/lib/i18n/config';

interface Rates { hourly: number | null; shift: number | null; daily: number | null }

export function BookingForm({ nurseId, rates }: { nurseId: string; rates: Rates }) {
  const dict = useDict();
  const locale = useLocale();
  const [result, setResult] = useState<ActionResult<{ id: string }> | null>(null);
  const today = todayBeirut();
  const units = [
    rates.daily != null && 'day', rates.shift != null && 'shift', rates.hourly != null && 'hour',
  ].filter(Boolean) as ('day' | 'shift' | 'hour')[];
  if (units.length === 0) units.push('day');

  const { register, handleSubmit, watch, reset, formState: { errors, isSubmitting } } = useForm<BookingValues>({
    resolver: zResolver<BookingValues>(bookingSchema),
    defaultValues: { nurse_id: nurseId, start_date: addDays(today, 1), end_date: addDays(today, 1), shift: 'day', rate_unit: units[0], note: '' },
  });
  const fe = (e?: { message?: unknown }) => (e?.message ? validationText(dict, String(e.message)) : undefined);
  const [start, end, shift, unit] = watch(['start_date', 'end_date', 'shift', 'rate_unit']);

  const estimate = useMemo(() => {
    if (!start || !end || end < start) return null;
    const days = daysBetween(start, end);
    const rate = unit === 'hour' ? rates.hourly : unit === 'shift' ? rates.shift : rates.daily;
    if (rate == null) return null;
    const hours = shift === 'full_day' ? 24 : 12; // mirrors the database calculation
    return unit === 'hour' ? rate * hours * days : rate * days;
  }, [start, end, shift, unit, rates]);

  if (result?.ok) {
    return (
      <div className="space-y-3">
        <Alert tone="success">{dict.nurseProfile.requestSent}</Alert>
        <div className="flex gap-2">
          <Link className="text-sm font-medium text-primary hover:underline" href={href(locale, '/dashboard')}>{dict.nav.dashboard}</Link>
          <button type="button" className="text-sm text-muted-foreground hover:underline" onClick={() => { setResult(null); reset(); }}>{dict.nurseProfile.bookTitle}</button>
        </div>
      </div>
    );
  }

  return (
    <form noValidate className="space-y-3" onSubmit={handleSubmit(async (v) => setResult(await createBookingAction(v)))}>
      <input type="hidden" {...register('nurse_id')} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={dict.nurseProfile.startDate} error={fe(errors.start_date)} htmlFor="start_date">
          <Input id="start_date" type="date" min={today} dir="ltr" aria-invalid={!!errors.start_date} {...register('start_date')} />
        </Field>
        <Field label={dict.nurseProfile.endDate} error={fe(errors.end_date)} htmlFor="end_date">
          <Input id="end_date" type="date" min={start || today} dir="ltr" aria-invalid={!!errors.end_date} {...register('end_date')} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={dict.nurseProfile.shift} htmlFor="shift">
          <Select id="shift" {...register('shift')}>
            {(['day', 'night', 'full_day', 'flexible'] as const).map((s) => <option key={s} value={s}>{dict.enums.shift[s]}</option>)}
          </Select>
        </Field>
        <Field label={dict.nurseProfile.rateUnit} htmlFor="rate_unit">
          <Select id="rate_unit" {...register('rate_unit')}>
            {units.map((u) => <option key={u} value={u}>{dict.enums.priceUnitLabel[u]}</option>)}
          </Select>
        </Field>
      </div>
      <Field label={dict.nurseProfile.noteLabel} error={fe(errors.note)} htmlFor="note">
        <Textarea id="note" rows={3} maxLength={1500} placeholder={dict.nurseProfile.notePlaceholder} {...register('note')} />
      </Field>
      <div className="flex items-center justify-between rounded-xl bg-brand-50 px-3 py-2.5 text-sm">
        <span className="text-muted-foreground">{dict.nurseProfile.estimate}</span>
        <span className="text-lg font-bold" dir="ltr">{estimate == null ? '—' : formatUsd(estimate)}</span>
      </div>
      <ResultMessage result={result} />
      <SubmitButton pending={isSubmitting} className="w-full" size="lg">{dict.nurseProfile.sendRequest}</SubmitButton>
    </form>
  );
}
