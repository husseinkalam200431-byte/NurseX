'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Input, Field } from '@/components/ui/form-controls';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { ResultMessage } from '@/components/action-controls';
import { useDict } from '@/components/dictionary-provider';
import { purgeRetentionAction, setRetentionDaysAction } from '@/actions/admin';
import { fmt } from '@/lib/i18n/get-dictionary';
import { errorText, type ActionResult } from '@/lib/action';

/** Admin: how long closed cases' private patient details are kept, plus a manual purge with preview. */
export function RetentionControls({ days }: { days: number }) {
  const dict = useDict();
  const router = useRouter();
  const t = dict.privacy;
  const [value, setValue] = useState(String(days));
  const [saved, setSaved] = useState<ActionResult | null>(null);
  const [purgeMsg, setPurgeMsg] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [pending, start] = useTransition();

  const save = () => start(async () => {
    const r = await setRetentionDaysAction(Number(value));
    setSaved(r);
    if (r.ok) router.refresh();
  });
  const purge = (dryRun: boolean) => {
    if (!dryRun && !window.confirm(t.purgeConfirm)) return;
    start(async () => {
      const r = await purgeRetentionAction(dryRun);
      if (!r.ok || !r.data) { setPurgeMsg({ tone: 'error', text: errorText(dict, r.ok ? 'generic' : r.code) }); return; }
      setPurgeMsg({
        tone: dryRun ? 'info' : 'success',
        text: fmt(dryRun ? t.purgePreviewResult : t.purgeDoneResult, { details: r.data.details_purged, shells: r.data.shells_removed, days: r.data.retention_days }),
      });
      if (!dryRun) router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.retentionHelp}</p>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t.retentionDays} htmlFor="retention_days">
          <Input id="retention_days" type="number" min={30} max={3650} step={1} dir="ltr" className="w-40" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Button type="button" disabled={pending} onClick={save}>{dict.common.save}</Button>
      </div>
      <ResultMessage result={saved} success={t.retentionSaved} />
      <div className="flex flex-wrap gap-2 border-t pt-4">
        <Button type="button" variant="outline" disabled={pending} onClick={() => purge(true)}>{t.purgePreview}</Button>
        <Button type="button" variant="destructive" disabled={pending} onClick={() => purge(false)}>{t.purgeRun}</Button>
      </div>
      {purgeMsg && <Alert tone={purgeMsg.tone}>{purgeMsg.text}</Alert>}
    </div>
  );
}
