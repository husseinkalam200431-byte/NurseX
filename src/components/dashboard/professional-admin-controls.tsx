'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Field, Input, Select } from '@/components/ui/form-controls';
import { ActionButton, ActionForm, ResultMessage } from '@/components/action-controls';
import { useDict } from '@/components/dictionary-provider';
import {
  expiryCheckAction, reinstateProfessionalAction, requireCategoriesAction, setEligibilityAction, suspendProfessionalAction, updateScopeRuleAction,
} from '@/actions/admin';
import type { ActionResult } from '@/lib/action';

/** Suspend with a required reason, or reinstate. Suspension takes the profile offline immediately. */
export function SuspendControl({ nurseId, suspended }: { nurseId: string; suspended: boolean }) {
  const dict = useDict();
  const a = dict.prof.admin;
  if (suspended) {
    return <ActionButton size="sm" variant="outline" action={reinstateProfessionalAction.bind(null, nurseId)}>{a.reinstate}</ActionButton>;
  }
  return (
    <ActionForm action={suspendProfessionalAction.bind(null, nurseId)} submitLabel={a.suspend} submitVariant="outline" resetOnSuccess className="flex flex-wrap items-end gap-2">
      <Field label={a.reason} className="min-w-[12rem] flex-1"><Input name="reason" required minLength={3} maxLength={500} /></Field>
    </ActionForm>
  );
}

export function EligibilityForm({ nurseId, current }: { nurseId: string; current: string }) {
  const dict = useDict();
  const a = dict.prof.admin;
  const labels = dict.prof.eligibility as Record<string, string>;
  return (
    <ActionForm action={setEligibilityAction.bind(null, nurseId)} submitLabel={a.saveEligibility} submitVariant="outline" className="flex flex-wrap items-end gap-2">
      <Field label={a.setEligibility}>
        <Select name="status" defaultValue={current}>{Object.entries(labels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
      </Field>
      <Field label={dict.dash.admin.note} className="min-w-[10rem] flex-1"><Input name="note" maxLength={500} /></Field>
    </ActionForm>
  );
}

export interface ScopeRuleView { id: number; independent_home_care: string; source_note: string | null; confirmed_by: string | null; confirmed_on: string | null }

/** One scope rule. UNSET is the default; any other value needs a written source and a confirmation date. */
export function ScopeRuleForm({ rule, label }: { rule: ScopeRuleView; label: string }) {
  const dict = useDict();
  const a = dict.prof.admin;
  const statuses = a.ruleStatus as Record<string, string>;
  return (
    <ActionForm action={updateScopeRuleAction.bind(null, rule.id)} submitLabel={a.saveRule} successMessage={dict.common.saved} submitVariant="outline">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={label}>
          <Select name="independent_home_care" defaultValue={rule.independent_home_care}>{Object.entries(statuses).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        </Field>
        <Field label={a.confirmedOn}><Input name="confirmed_on" type="date" dir="ltr" defaultValue={rule.confirmed_on ?? ''} /></Field>
        <Field label={a.sourceNote} className="sm:col-span-2"><Input name="source_note" maxLength={500} defaultValue={rule.source_note ?? ''} /></Field>
        <Field label={a.confirmedBy} className="sm:col-span-2"><Input name="confirmed_by" maxLength={160} defaultValue={rule.confirmed_by ?? ''} /></Field>
      </div>
    </ActionForm>
  );
}

/** Maintenance actions: send uncategorised verified profiles back to review; check for expired documents. */
export function ProfessionalMaintenance() {
  const dict = useDict();
  const a = dict.prof.admin;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult<{ count: number }> | null>(null);
  const [count, setCount] = useState<number | null>(null);

  const run = (fn: () => Promise<ActionResult<{ count: number }>>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => {
      const r = await fn();
      setResult(r);
      setCount(r.ok ? (r.data?.count ?? null) : null);
      if (r.ok) router.refresh();
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={pending}
          onClick={() => run(requireCategoriesAction, a.requireCategoriesConfirm)}>
          {a.requireCategories}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => run(() => expiryCheckAction(true))}>{a.expiryDry}</Button>
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => run(() => expiryCheckAction(false), a.expiryRun + '?')}>{a.expiryRun}</Button>
      </div>
      {result?.ok && count !== null && <Alert tone="info">{count}</Alert>}
      <ResultMessage result={result} success={dict.common.saved} />
    </div>
  );
}
