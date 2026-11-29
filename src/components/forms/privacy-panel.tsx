'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Download } from 'lucide-react';
import { Input, Field } from '@/components/ui/form-controls';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { ResultMessage, SubmitButton } from '@/components/action-controls';
import { useDict, useLocale } from '@/components/dictionary-provider';
import { deleteAccountAction } from '@/actions/account';
import { href } from '@/lib/i18n/config';
import { cn } from '@/lib/utils';
import type { ActionResult } from '@/lib/action';

/** "Download my data" + "Delete my account". `blockers` come from the database (account_deletion_blockers). */
export function PrivacyPanel({ blockers }: { blockers: string[] }) {
  const dict = useDict();
  const locale = useLocale();
  const router = useRouter();
  const t = dict.privacy;
  const [result, setResult] = useState<ActionResult<{ mode: string }> | null>(null);
  const { register, handleSubmit, formState: { isSubmitting } } = useForm<{ password: string; confirm: string }>({ defaultValues: { password: '', confirm: '' } });
  const blocked = blockers.length > 0;

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h3 className="font-semibold">{t.exportTitle}</h3>
        <p className="text-sm text-muted-foreground">{t.exportText}</p>
        <a href="/auth/export" download className={cn(buttonVariants({ variant: 'outline' }), 'inline-flex gap-2')}>
          <Download className="h-4 w-4" aria-hidden />{t.exportButton}
        </a>
      </section>

      <section className="space-y-3 border-t pt-6">
        <h3 className="font-semibold text-destructive">{t.deleteTitle}</h3>
        <p className="text-sm text-muted-foreground">{t.deleteText}</p>
        <p className="text-sm text-muted-foreground">{t.retentionNote}</p>
        {blockers.includes('admin_account') && <Alert tone="warning">{t.blockedAdmin}</Alert>}
        {blockers.includes('active_bookings') && <Alert tone="warning">{t.blockedActive}</Alert>}
        {!blocked && (
          <form noValidate className="max-w-md space-y-3" onSubmit={handleSubmit(async (v) => {
            if (!window.confirm(t.deleteConfirmDialog)) return;
            const r = await deleteAccountAction(v);
            setResult(r);
            if (r.ok) { router.replace(href(locale, '/')); router.refresh(); }
          })}>
            <Field label={t.passwordLabel} htmlFor="delete_password">
              <Input id="delete_password" type="password" autoComplete="current-password" dir="ltr" {...register('password')} />
            </Field>
            <Field label={t.confirmLabel} htmlFor="delete_confirm">
              <Input id="delete_confirm" autoComplete="off" autoCapitalize="characters" dir="ltr" placeholder={t.confirmWord} {...register('confirm')} />
            </Field>
            <ResultMessage result={result} />
            <SubmitButton pending={isSubmitting} variant="destructive">{t.deleteButton}</SubmitButton>
          </form>
        )}
      </section>
    </div>
  );
}
