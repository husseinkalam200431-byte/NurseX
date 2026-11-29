'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Input, Select, Field } from '@/components/ui/form-controls';
import { ResultMessage, SubmitButton } from '@/components/action-controls';
import { useDict, useLocale } from '@/components/dictionary-provider';
import { updateAccountAction } from '@/actions/auth';
import { zResolver } from '@/lib/form';
import { accountSchema } from '@/lib/validation';
import { validationText, type ActionResult } from '@/lib/action';

type Values = { full_name: string; phone: string; locale: 'en' | 'ar' };

export function AccountForm({ defaults }: { defaults: Values }) {
  const dict = useDict();
  const locale = useLocale();
  const router = useRouter();
  const [result, setResult] = useState<ActionResult | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zResolver<Values>(accountSchema), defaultValues: defaults });
  const fe = (e?: { message?: unknown }) => (e?.message ? validationText(dict, String(e.message)) : undefined);

  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit(async (v) => {
      const r = await updateAccountAction(v);
      setResult(r);
      // changing the preferred language also switches the interface
      if (r.ok && v.locale !== locale) {
        const parts = window.location.pathname.split('/');
        parts[1] = v.locale;
        router.push(parts.join('/'));
      }
      router.refresh();
    })}>
      <Field label={dict.auth.fullName} error={fe(errors.full_name)} required htmlFor="full_name"><Input id="full_name" maxLength={120} {...register('full_name')} /></Field>
      <Field label={dict.dash.yourPhone} error={fe(errors.phone)} htmlFor="phone" hint="03 123 456 · +961 71 123 456"><Input id="phone" type="tel" dir="ltr" {...register('phone')} /></Field>
      <Field label={dict.nav.language} htmlFor="locale">
        <Select id="locale" {...register('locale')}><option value="en">English</option><option value="ar">العربية</option></Select>
      </Field>
      <ResultMessage result={result} success={dict.dash.accountSaved} />
      <SubmitButton pending={isSubmitting}>{dict.common.saveChanges}</SubmitButton>
    </form>
  );
}
