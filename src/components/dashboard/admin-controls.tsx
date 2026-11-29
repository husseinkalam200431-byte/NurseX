'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/form-controls';
import { ResultMessage } from '@/components/action-controls';
import { useDict } from '@/components/dictionary-provider';
import type { ActionResult } from '@/lib/action';

type FormAction = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

/** Approve / reject pair with an optional note. Both actions are bound server actions. */
export function ReviewControls({ approve, reject, approveLabel, rejectLabel, withNote = true }: {
  approve: FormAction; reject: FormAction; approveLabel?: string; rejectLabel?: string; withNote?: boolean;
}) {
  const dict = useDict();
  const router = useRouter();
  const [note, setNote] = useState('');
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();

  const run = (action: FormAction) => start(async () => {
    const fd = new FormData();
    fd.set('note', note);
    const r = await action(null, fd);
    setResult(r);
    if (r.ok) { setNote(''); router.refresh(); }
  });

  return (
    <div className="space-y-2">
      {withNote && <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder={dict.dash.admin.note} aria-label={dict.dash.admin.note} />}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={pending} onClick={() => run(approve)}>{approveLabel ?? dict.dash.admin.approve}</Button>
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(reject)}>{rejectLabel ?? dict.dash.admin.reject}</Button>
      </div>
      <ResultMessage result={result} />
    </div>
  );
}

/** Report workflow: investigate / resolve / dismiss with an admin note. */
export function ReportControls({ investigate, resolve, dismiss }: { investigate: FormAction; resolve: FormAction; dismiss: FormAction }) {
  const dict = useDict();
  const a = dict.dash.admin;
  const router = useRouter();
  const [note, setNote] = useState('');
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const run = (action: FormAction) => start(async () => {
    const fd = new FormData();
    fd.set('note', note);
    const r = await action(null, fd);
    setResult(r);
    if (r.ok) { setNote(''); router.refresh(); }
  });
  return (
    <div className="space-y-2">
      <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder={a.adminNote} aria-label={a.adminNote} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(investigate)}>{a.investigate}</Button>
        <Button type="button" size="sm" disabled={pending} onClick={() => run(resolve)}>{a.resolve}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => run(dismiss)}>{a.dismiss}</Button>
      </div>
      <ResultMessage result={result} />
    </div>
  );
}
