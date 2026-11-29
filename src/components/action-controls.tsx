'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { useDict } from '@/components/dictionary-provider';
import { errorText, validationText, type ActionResult } from '@/lib/action';

export function ResultMessage({ result, success }: { result: ActionResult<any> | null | undefined; success?: string }) {
  const dict = useDict();
  if (!result) return null;
  if (result.ok) return success ? <Alert tone="success">{success}</Alert> : null;
  const fieldMsgs = result.fields ? Object.values(result.fields).map((k) => validationText(dict, k)) : [];
  return (
    <Alert tone="error">
      {errorText(dict, result.code)}
      {result.code === 'validation' && fieldMsgs.length > 0 && <ul className="mt-1 list-disc ps-4 text-xs">{Array.from(new Set(fieldMsgs)).map((m) => <li key={m}>{m}</li>)}</ul>}
    </Alert>
  );
}

/** Button that runs a (bound) server action, shows progress and any error, then refreshes the page data. */
export function ActionButton({
  action, children, confirm, onDone, errorInline = true, ...props
}: { action: () => Promise<ActionResult<any>>; confirm?: boolean; onDone?: (r: ActionResult<any>) => void; errorInline?: boolean } & Omit<ButtonProps, 'onClick'>) {
  const dict = useDict();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        disabled={pending || props.disabled}
        {...props}
        onClick={() => {
          if (confirm && !window.confirm(dict.common.confirmDelete)) return;
          setError(null);
          start(async () => {
            const r = await action();
            if (!r.ok) setError(errorText(dict, r.code));
            else router.refresh();
            onDone?.(r);
          });
        }}
      >
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {children}
      </Button>
      {errorInline && error && <span role="alert" className="max-w-[16rem] text-xs font-medium text-destructive">{error}</span>}
    </span>
  );
}

export function SubmitButton({ children, pending, ...props }: ButtonProps & { pending?: boolean }) {
  return (
    <Button type="submit" disabled={pending || props.disabled} {...props}>
      {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </Button>
  );
}

/** <form> wired to a server action with useActionState: shows errors/success and optionally resets on success. */
export function ActionForm({
  action, children, submitLabel, successMessage, resetOnSuccess, className, submitVariant, submitClassName, hideSubmit,
}: {
  action: (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;
  children: React.ReactNode; submitLabel?: string; successMessage?: string; resetOnSuccess?: boolean; className?: string;
  submitVariant?: ButtonProps['variant']; submitClassName?: string; hideSubmit?: boolean;
}) {
  const dict = useDict();
  const ref = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(action, null);
  useEffect(() => { if (state?.ok && resetOnSuccess) ref.current?.reset(); }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={formAction} className={className ?? 'space-y-3'}>
      {children}
      <ResultMessage result={state} success={successMessage} />
      {!hideSubmit && <SubmitButton pending={pending} variant={submitVariant} className={submitClassName}>{submitLabel ?? dict.common.submit}</SubmitButton>}
    </form>
  );
}
