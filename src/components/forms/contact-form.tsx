'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Input, Textarea, Field } from '@/components/ui/form-controls';
import { SubmitButton, ResultMessage } from '@/components/action-controls';
import { Alert } from '@/components/ui/alert';
import { useDict } from '@/components/dictionary-provider';
import { submitContactAction } from '@/actions/shared';
import { zResolver } from '@/lib/form';
import { contactSchema, type ContactValues } from '@/lib/validation';
import { validationText, type ActionResult } from '@/lib/action';

export function ContactForm() {
  const dict = useDict();
  const [result, setResult] = useState<ActionResult | null>(null);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<ContactValues>({ resolver: zResolver<ContactValues>(contactSchema) });
  const fe = (e?: { message?: unknown }) => (e?.message ? validationText(dict, String(e.message)) : undefined);

  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit(async (v) => {
      const r = await submitContactAction(v);
      setResult(r);
      if (r.ok) reset();
    })}>
      {result?.ok && <Alert tone="success">{dict.contact.sent}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={dict.contact.name} error={fe(errors.name)} required htmlFor="name"><Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...register('name')} /></Field>
        <Field label={dict.contact.email} error={fe(errors.email)} required htmlFor="email"><Input id="email" type="email" dir="ltr" autoComplete="email" aria-invalid={!!errors.email} {...register('email')} /></Field>
      </div>
      <Field label={dict.contact.subject} error={fe(errors.subject)} htmlFor="subject"><Input id="subject" {...register('subject')} /></Field>
      <Field label={dict.contact.message} error={fe(errors.message)} required htmlFor="message"><Textarea id="message" rows={6} aria-invalid={!!errors.message} {...register('message')} /></Field>
      {/* honeypot: hidden from people, filled by bots */}
      <div className="hidden" aria-hidden><input tabIndex={-1} autoComplete="off" {...register('website')} /></div>
      {result && !result.ok && <ResultMessage result={result} />}
      <SubmitButton pending={isSubmitting}>{dict.contact.send}</SubmitButton>
    </form>
  );
}
