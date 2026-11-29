'use client';

import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/form-controls';
import { ActionButton, ActionForm, ResultMessage } from '@/components/action-controls';
import { useDict, useLocale } from '@/components/dictionary-provider';
import { declareNonLebaneseAction, endSupervisionAction, requestSupervisionAction, setNurseCategoryAction } from '@/actions/nurse';
import { formatDate } from '@/lib/utils';
import type { ActionResult } from '@/lib/action';

const fmt = (template: string, vars: Record<string, string>) => template.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');

export interface CategoryOption { id: number; name: string }
export interface ChecklistRow { kind: string; status: string }
export interface SupervisionRow { id: string; supervisor_type: string; supervisor_name: string; starts_on: string | null; ends_on: string | null; status: string; review_note: string | null }

/** Choose the professional category (the public title comes from it, never from free text). */
export function CategoryForm({ nurseId, categories, current, verified }: { nurseId: string; categories: CategoryOption[]; current: number | null; verified: boolean }) {
  const dict = useDict();
  const t = dict.prof;
  const [value, setValue] = useState(current ? String(current) : '');
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{t.categoryHelp}</p>
      <Field label={t.categoryLabel} htmlFor="category_id">
        <Select id="category_id" value={value} onChange={(e) => setValue(e.target.value)}>
          <option value="">{t.categoryNone}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
      {verified && value !== String(current ?? '') && <Alert tone="warning">{t.categoryChangeWarning}</Alert>}
      <Button
        type="button" disabled={pending || !value || value === String(current ?? '')}
        onClick={async () => { setPending(true); setResult(await setNurseCategoryAction(nurseId, Number(value))); setPending(false); }}
      >{t.saveCategory}</Button>
      <ResultMessage result={result} success={dict.common.saved} />
    </div>
  );
}

/** Required-documents checklist. The upload form lives in the certificates card below it. */
export function DocumentChecklist({ rows }: { rows: ChecklistRow[] }) {
  const dict = useDict();
  const t = dict.prof;
  const kinds = dict.enums.certificateKind as Record<string, string>;
  const labels = t.docStatus as Record<string, string>;
  if (rows.length === 0) return null;
  return (
    <div className="space-y-2">
      <h4 className="font-semibold">{t.checklistTitle}</h4>
      <p className="text-sm text-muted-foreground">{t.checklistHelp}</p>
      <ul className="divide-y rounded-xl border bg-card">
        {rows.map((r) => (
          <li key={r.kind} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
            <span>{kinds[r.kind] ?? r.kind}</span>
            <StatusBadge status={r.status} label={labels[r.status] ?? r.status} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BlockerList({ blockers }: { blockers: string[] }) {
  const dict = useDict();
  const t = dict.prof;
  const kinds = dict.enums.certificateKind as Record<string, string>;
  const b = t.blockers as Record<string, string>;
  if (blockers.length === 0) return null;
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">{t.blockersTitle}</p>
      <ul className="list-disc space-y-0.5 ps-5 text-sm text-muted-foreground">
        {blockers.map((x) => (
          <li key={x}>{x.startsWith('document:') ? fmt(b.document, { kind: kinds[x.slice(9)] ?? x.slice(9) }) : b[x] ?? x}</li>
        ))}
      </ul>
    </div>
  );
}

/** Declaring non-Lebanese status keeps the profile pending and unbookable until an administrator verifies eligibility. */
export function EligibilityControl({ nurseId, isNonLebanese, status }: { nurseId: string; isNonLebanese: boolean; status: string }) {
  const dict = useDict();
  const t = dict.prof;
  const labels = t.eligibility as Record<string, string>;
  return (
    <div className="space-y-3">
      {isNonLebanese ? (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">{t.eligibilityLabel}:</span>
            <StatusBadge status={status} label={labels[status] ?? status} />
          </div>
          {status !== 'verified' && <Alert tone="warning">{t.eligibilityPendingNotice}</Alert>}
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t.nonLebaneseHelp}</p>
          <ActionButton variant="outline" size="sm" action={declareNonLebaneseAction.bind(null, nurseId)}>{t.nonLebanese}</ActionButton>
        </>
      )}
    </div>
  );
}

export function SupervisionManager({ nurseId, rows, required }: { nurseId: string; rows: SupervisionRow[]; required: boolean }) {
  const dict = useDict();
  const locale = useLocale();
  const t = dict.prof;
  const types = t.supervisorTypes as Record<string, string>;
  const statuses = t.supervisionStatus as Record<string, string>;
  return (
    <div className="space-y-4">
      {required && <Alert tone="info">{t.supervisionNotice}</Alert>}
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">{t.supervisionNone}</p> : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="font-medium">{r.supervisor_name} <Badge tone="neutral">{types[r.supervisor_type] ?? r.supervisor_type}</Badge></p>
                {(r.starts_on || r.ends_on) && <p className="text-xs text-muted-foreground">{r.starts_on ? formatDate(r.starts_on, locale) : '—'} → {r.ends_on ? formatDate(r.ends_on, locale) : '—'}</p>}
                {r.status === 'rejected' && r.review_note && <p className="text-xs text-destructive">{r.review_note}</p>}
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={r.status} label={statuses[r.status] ?? r.status} />
                {(r.status === 'pending' || r.status === 'approved') && (
                  <ActionButton size="sm" variant="ghost" confirm action={endSupervisionAction.bind(null, r.id)}>{t.endArrangement}</ActionButton>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="rounded-xl border bg-muted/40 p-4">
        <ActionForm action={requestSupervisionAction.bind(null, nurseId)} submitLabel={t.supervisionAdd} resetOnSuccess successMessage={dict.common.saved}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t.supervisorType} htmlFor="supervisor_type">
              <Select id="supervisor_type" name="supervisor_type" defaultValue="physician">
                {Object.entries(types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Field label={t.supervisorName} required htmlFor="supervisor_name"><Input id="supervisor_name" name="supervisor_name" required minLength={2} maxLength={120} /></Field>
            <Field label={t.supervisorRef} htmlFor="supervisor_license_ref" className="sm:col-span-2"><Input id="supervisor_license_ref" name="supervisor_license_ref" maxLength={80} dir="ltr" /></Field>
            <Field label={t.startsOn} htmlFor="starts_on"><Input id="starts_on" name="starts_on" type="date" dir="ltr" /></Field>
            <Field label={t.endsOn} htmlFor="ends_on"><Input id="ends_on" name="ends_on" type="date" dir="ltr" /></Field>
          </div>
        </ActionForm>
      </div>
    </div>
  );
}
