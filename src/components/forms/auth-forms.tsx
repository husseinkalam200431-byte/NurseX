'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { HeartPulse, Stethoscope, Building2, MailCheck } from 'lucide-react';
import { Input, Field } from '@/components/ui/form-controls';
import { Alert } from '@/components/ui/alert';
import { SubmitButton, ResultMessage } from '@/components/action-controls';
import { useDict, useLocale } from '@/components/dictionary-provider';
import { forgotPasswordAction, loginAction, registerAction, resetPasswordAction } from '@/actions/auth';
import { zResolver } from '@/lib/form';
import { forgotSchema, loginSchema, registerSchema, resetSchema, type LoginValues, type RegisterValues } from '@/lib/validation';
import { validationText, type ActionResult } from '@/lib/action';
import { href } from '@/lib/i18n/config';
import { cn, safeNext } from '@/lib/utils';

function useFieldError() {
  const dict = useDict();
  return (e?: { message?: unknown }) => (e?.message ? validationText(dict, String(e.message)) : undefined);
}

/** Apply server-side field errors (returned as `fields`) onto the RHF form. */
function applyServerFields(r: ActionResult<any>, setError: (name: any, e: { message: string }) => void) {
  if (!r.ok && r.fields) Object.entries(r.fields).forEach(([k, m]) => setError(k, { message: m }));
}

export function LoginForm({ next, linkError }: { next?: string; linkError?: boolean }) {
  const dict = useDict();
  const locale = useLocale();
  const router = useRouter();
  const fe = useFieldError();
  const [result, setResult] = useState<ActionResult<any> | null>(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<LoginValues>({ resolver: zResolver<LoginValues>(loginSchema) });

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(async (values) => {
        const r = await loginAction(values, locale, safeNext(next, '') || undefined);
        setResult(r);
        applyServerFields(r, setError);
        if (r.ok && r.data) { router.replace(r.data.redirectTo); router.refresh(); }
      })}
    >
      {linkError && <Alert tone="error">{dict.errors.generic}</Alert>}
      <Field label={dict.common.email} error={fe(errors.email)} htmlFor="email">
        <Input id="email" type="email" autoComplete="email" dir="ltr" aria-invalid={!!errors.email} {...register('email')} />
      </Field>
      <Field label={dict.common.password} error={fe(errors.password)} htmlFor="password">
        <Input id="password" type="password" autoComplete="current-password" dir="ltr" aria-invalid={!!errors.password} {...register('password')} />
      </Field>
      <div className="text-end text-sm"><Link className="text-primary hover:underline" href={href(locale, '/forgot-password')}>{dict.auth.forgot}</Link></div>
      <ResultMessage result={result} />
      <SubmitButton pending={isSubmitting} className="w-full" size="lg">{dict.auth.submitLogin}</SubmitButton>
    </form>
  );
}

const roleIcons = { patient: HeartPulse, nurse: Stethoscope, agency: Building2 } as const;

export function RegisterForm({ defaultRole = 'patient' }: { defaultRole?: 'patient' | 'nurse' | 'agency' }) {
  const dict = useDict();
  const locale = useLocale();
  const router = useRouter();
  const fe = useFieldError();
  const [result, setResult] = useState<ActionResult<{ needsConfirmation: boolean }> | null>(null);
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null);
  const { register, handleSubmit, setError, watch, setValue, formState: { errors, isSubmitting } } = useForm<RegisterValues>({
    resolver: zResolver<RegisterValues>(registerSchema),
    defaultValues: { role: defaultRole, full_name: '', agency_name: '', email: '', phone: '', password: '', confirm: '', agree: undefined },
  });
  const role = watch('role');

  if (confirmEmail) {
    return (
      <div className="py-4 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-teal-50 text-teal-600"><MailCheck className="h-7 w-7" /></div>
        <h2 className="text-xl font-bold">{dict.auth.checkEmailTitle}</h2>
        <p className="mt-2 text-muted-foreground">{dict.auth.checkEmailText.replace('{email}', confirmEmail)}</p>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(async (values) => {
        const r = await registerAction(values, locale);
        setResult(r);
        applyServerFields(r, setError);
        if (r.ok) {
          if (r.data?.needsConfirmation) setConfirmEmail(values.email);
          else { router.replace(href(locale, '/dashboard')); router.refresh(); }
        }
      })}
    >
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{dict.auth.iAm}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {(['patient', 'nurse', 'agency'] as const).map((r) => {
            const Icon = roleIcons[r];
            const selected = role === r;
            return (
              <label key={r} className={cn('flex cursor-pointer flex-col gap-1 rounded-xl border p-3 text-sm transition-all', selected ? 'border-primary bg-brand-50 ring-2 ring-primary/30' : 'hover:bg-muted')}>
                <input type="radio" value={r} className="sr-only" checked={selected} onChange={() => setValue('role', r)} />
                <span className="flex items-center gap-2 font-semibold"><Icon className={cn('h-4 w-4', selected ? 'text-primary' : 'text-muted-foreground')} />{dict.roles[r]}</span>
                <span className="text-xs text-muted-foreground">{dict.auth.roleDesc[r]}</span>
              </label>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{dict.auth.adminNote}</p>
      </fieldset>

      <Field label={dict.auth.fullName} error={fe(errors.full_name)} required htmlFor="full_name">
        <Input id="full_name" autoComplete="name" aria-invalid={!!errors.full_name} {...register('full_name')} />
      </Field>
      {role === 'agency' && (
        <Field label={dict.auth.agencyName} error={fe(errors.agency_name)} required htmlFor="agency_name">
          <Input id="agency_name" aria-invalid={!!errors.agency_name} {...register('agency_name')} />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={dict.common.email} error={fe(errors.email)} required htmlFor="email">
          <Input id="email" type="email" autoComplete="email" dir="ltr" aria-invalid={!!errors.email} {...register('email')} />
        </Field>
        <Field label={dict.common.phone} error={fe(errors.phone)} required={role !== 'patient'} htmlFor="phone" hint="03 123 456 · +961 71 123 456">
          <Input id="phone" type="tel" autoComplete="tel" dir="ltr" placeholder="+961 71 123 456" aria-invalid={!!errors.phone} {...register('phone')} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={dict.common.password} error={fe(errors.password)} required hint={dict.auth.passwordHint} htmlFor="password">
          <Input id="password" type="password" autoComplete="new-password" dir="ltr" aria-invalid={!!errors.password} {...register('password')} />
        </Field>
        <Field label={dict.auth.confirmPassword} error={fe(errors.confirm)} required htmlFor="confirm">
          <Input id="confirm" type="password" autoComplete="new-password" dir="ltr" aria-invalid={!!errors.confirm} {...register('confirm')} />
        </Field>
      </div>
      <div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1 h-4 w-4 rounded border-input accent-[hsl(var(--primary))]" {...register('agree')} />
          <span>
            {dict.auth.agree} <Link href={href(locale, '/terms')} target="_blank" className="text-primary hover:underline">{dict.auth.terms}</Link> {dict.auth.and}{' '}
            <Link href={href(locale, '/privacy')} target="_blank" className="text-primary hover:underline">{dict.auth.privacy}</Link>
          </span>
        </label>
        {errors.agree && <p role="alert" className="mt-1 text-xs font-medium text-destructive">{fe(errors.agree)}</p>}
      </div>
      <ResultMessage result={result} />
      <SubmitButton pending={isSubmitting} className="w-full" size="lg">{dict.auth.submitRegister}</SubmitButton>
    </form>
  );
}

export function ForgotForm() {
  const dict = useDict();
  const locale = useLocale();
  const fe = useFieldError();
  const [done, setDone] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<{ email: string }>({ resolver: zResolver<{ email: string }>(forgotSchema) });
  if (done) return <Alert tone="success">{dict.auth.resetSent}</Alert>;
  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit(async (v) => { await forgotPasswordAction(v, locale); setDone(true); })}>
      <Field label={dict.common.email} error={fe(errors.email)} htmlFor="email">
        <Input id="email" type="email" autoComplete="email" dir="ltr" aria-invalid={!!errors.email} {...register('email')} />
      </Field>
      <SubmitButton pending={isSubmitting} className="w-full">{dict.auth.sendLink}</SubmitButton>
    </form>
  );
}

export function ResetForm() {
  const dict = useDict();
  const locale = useLocale();
  const router = useRouter();
  const fe = useFieldError();
  const [result, setResult] = useState<ActionResult | null>(null);
  const [done, setDone] = useState(false);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<{ password: string; confirm: string }>({
    resolver: zResolver<{ password: string; confirm: string }>(resetSchema),
  });
  if (done) {
    return (
      <div className="space-y-4">
        <Alert tone="success">{dict.auth.passwordUpdated}</Alert>
        <SubmitButton className="w-full" onClick={() => router.replace(href(locale, '/dashboard'))}>{dict.nav.dashboard}</SubmitButton>
      </div>
    );
  }
  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit(async (v) => {
      const r = await resetPasswordAction(v);
      setResult(r); applyServerFields(r, setError);
      if (r.ok) setDone(true);
    })}>
      <Field label={dict.common.password} error={fe(errors.password)} hint={dict.auth.passwordHint} htmlFor="password">
        <Input id="password" type="password" autoComplete="new-password" dir="ltr" aria-invalid={!!errors.password} {...register('password')} />
      </Field>
      <Field label={dict.auth.confirmPassword} error={fe(errors.confirm)} htmlFor="confirm">
        <Input id="confirm" type="password" autoComplete="new-password" dir="ltr" aria-invalid={!!errors.confirm} {...register('confirm')} />
      </Field>
      <ResultMessage result={result} />
      <SubmitButton pending={isSubmitting} className="w-full">{dict.auth.updatePassword}</SubmitButton>
    </form>
  );
}
