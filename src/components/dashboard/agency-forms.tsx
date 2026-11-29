'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Plus } from 'lucide-react';
import { Input, Textarea, Field } from '@/components/ui/form-controls';
import { Button } from '@/components/ui/button';
import { ResultMessage, SubmitButton } from '@/components/action-controls';
import { LocationSelect } from '@/components/location-select';
import { useDict, useLocale } from '@/components/dictionary-provider';
import { createAgencyNurseAction, saveAgencyProfileAction } from '@/actions/agency';
import { zResolver } from '@/lib/form';
import { agencyProfileSchema } from '@/lib/validation';
import { validationText, errorText, type ActionResult } from '@/lib/action';
import { href } from '@/lib/i18n/config';
import type { RefCity, RefItem } from '@/lib/refdata';

export function AddNurseForm() {
  const dict = useDict();
  const locale = useLocale();
  const router = useRouter();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setError(null);
        const r = await createAgencyNurseAction(name);
        setBusy(false);
        if (!r.ok) { setError(r.fields?.display_name ? validationText(dict, r.fields.display_name) : errorText(dict, r.code)); return; }
        router.push(href(locale, `/dashboard/agency/nurses/${r.data!.id}`));
        router.refresh();
      }}
    >
      <Field label={dict.dash.nurse.displayName} className="min-w-[14rem] flex-1" htmlFor="new_nurse" error={error ?? undefined}>
        <Input id="new_nurse" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} />
      </Field>
      <Button type="submit" disabled={busy || name.trim().length < 2}><Plus className="h-4 w-4" />{dict.dash.agency.addNurse}</Button>
    </form>
  );
}

type AgencyValues = { agency_name: string; description: string; license_number: string; governorate_id: string; city_id: string };

export function AgencyProfileForm({ defaults, governorates, cities }: { defaults: AgencyValues; governorates: RefItem[]; cities: RefCity[] }) {
  const dict = useDict();
  const t = dict.dash.agency;
  const [result, setResult] = useState<ActionResult | null>(null);
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm<AgencyValues>({ resolver: zResolver<AgencyValues>(agencyProfileSchema), defaultValues: defaults });
  const fe = (e?: { message?: unknown }) => (e?.message ? validationText(dict, String(e.message)) : undefined);

  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit(async (v) => setResult(await saveAgencyProfileAction(v)))}>
      <Field label={t.agencyName} error={fe(errors.agency_name)} required htmlFor="agency_name"><Input id="agency_name" maxLength={150} aria-invalid={!!errors.agency_name} {...register('agency_name')} /></Field>
      <Field label={t.description} error={fe(errors.description)} htmlFor="description"><Textarea id="description" rows={4} maxLength={2000} {...register('description')} /></Field>
      <Field label={t.licenseNumber} htmlFor="license_number"><Input id="license_number" maxLength={60} dir="ltr" {...register('license_number')} /></Field>
      <LocationSelect governorates={governorates} cities={cities} defaultGov={defaults.governorate_id} defaultCity={defaults.city_id} onChange={(g, c) => { setValue('governorate_id', g); setValue('city_id', c); }} />
      <ResultMessage result={result} success={dict.common.saved} />
      <SubmitButton pending={isSubmitting}>{dict.common.saveChanges}</SubmitButton>
    </form>
  );
}
