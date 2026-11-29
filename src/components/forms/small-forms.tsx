'use client';

import { useState } from 'react';
import { Flag, Send, Star } from 'lucide-react';
import { Select, Textarea, Field } from '@/components/ui/form-controls';
import { Button } from '@/components/ui/button';
import { ActionForm } from '@/components/action-controls';
import { useDict } from '@/components/dictionary-provider';
import { sendMessageAction, submitReportAction, submitReviewAction } from '@/actions/shared';
import { cn } from '@/lib/utils';

export function MessageForm({ recipientId, compact }: { recipientId: string; compact?: boolean }) {
  const dict = useDict();
  return (
    <ActionForm action={sendMessageAction} submitLabel={dict.messages.send} successMessage={dict.nurseProfile.messageSent} resetOnSuccess className={compact ? 'flex items-end gap-2' : 'space-y-3'} hideSubmit={compact}>
      <input type="hidden" name="recipient_id" value={recipientId} />
      <Textarea name="body" required maxLength={2000} rows={compact ? 1 : 3} placeholder={dict.messages.placeholder} aria-label={dict.messages.placeholder} className={compact ? 'min-h-10 flex-1' : ''} />
      {compact && <Button type="submit" size="icon" aria-label={dict.messages.send}><Send className="h-4 w-4 rtl:-scale-x-100" /></Button>}
    </ActionForm>
  );
}

export function ReportForm({ targetType, targetId }: { targetType: 'nurse' | 'agency' | 'case' | 'booking' | 'user' | 'review'; targetId: string }) {
  const dict = useDict();
  const [open, setOpen] = useState(false);
  if (!open) {
    return <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)}><Flag className="h-4 w-4" />{dict.nurseProfile.report}</Button>;
  }
  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="mb-3 font-semibold">{dict.report.title}</h3>
      <ActionForm action={submitReportAction} submitLabel={dict.report.submit} successMessage={dict.report.sent}>
        <input type="hidden" name="target_type" value={targetType} />
        <input type="hidden" name="target_id" value={targetId} />
        <Field label={dict.report.reason} htmlFor="reason">
          <Select id="reason" name="reason" required defaultValue="misconduct">
            {Object.entries(dict.enums.reportReason).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label={dict.report.details} htmlFor="details"><Textarea id="details" name="details" maxLength={2000} rows={3} placeholder={dict.report.detailsPh} /></Field>
      </ActionForm>
      <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => setOpen(false)}>{dict.common.cancel}</Button>
    </div>
  );
}

export function ReviewForm({ bookingId }: { bookingId: string }) {
  const dict = useDict();
  const [rating, setRating] = useState(5);
  return (
    <ActionForm action={submitReviewAction} submitLabel={dict.dash.patient.leaveReview} successMessage={dict.dash.patient.reviewSaved} className="space-y-3">
      <input type="hidden" name="booking_id" value={bookingId} />
      <input type="hidden" name="rating" value={rating} />
      <div>
        <span className="mb-1.5 block text-sm font-medium">{dict.dash.patient.rating}</span>
        <div className="flex gap-1" role="radiogroup" aria-label={dict.dash.patient.rating} dir="ltr">
          {[1, 2, 3, 4, 5].map((i) => (
            <button key={i} type="button" role="radio" aria-checked={rating === i} aria-label={`${i}`} onClick={() => setRating(i)}>
              <Star className={cn('h-7 w-7 transition-colors', i <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} />
            </button>
          ))}
        </div>
      </div>
      <Textarea name="comment" maxLength={1500} rows={3} placeholder={dict.dash.patient.reviewPlaceholder} aria-label={dict.dash.patient.yourReview} />
    </ActionForm>
  );
}
