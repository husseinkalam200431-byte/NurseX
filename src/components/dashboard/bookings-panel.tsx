import Link from 'next/link';
import { CalendarDays, MessageSquare, User } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { ActionButton } from '@/components/action-controls';
import { EmptyState } from '@/components/common';
import { ReviewForm } from '@/components/forms/small-forms';
import { cancelBookingAction, completeBookingAction, respondToBookingAction } from '@/actions/shared';
import { formatDateRange, formatDateTime, formatUsd, todayBeirut } from '@/lib/utils';
import { href, type Locale } from '@/lib/i18n/config';
import type { Dictionary } from '@/lib/i18n/get-dictionary';
import type { BookingBundle, BookingRow } from '@/lib/dashboard-data';

/**
 * Role-aware booking list. A booking is "mine as requester" when I am the patient_id,
 * otherwise I see it as the nurse / agency that must answer it.
 */
export function BookingsPanel({
  bundle, rows, userId, locale, dict, empty,
}: { bundle: BookingBundle; rows?: BookingRow[]; userId: string; locale: Locale; dict: Dictionary; empty?: string }) {
  const list = rows ?? bundle.rows;
  const today = todayBeirut();
  const b = dict.dash.patient;
  if (list.length === 0) return <EmptyState icon={<CalendarDays className="h-6 w-6" />} title={empty ?? dict.dash.noData} />;

  return (
    <div className="space-y-3">
      {list.map((row) => {
        const requester = row.patient_id === userId;
        const nurse = bundle.nurses.get(row.nurse_id);
        const counterpart = requester ? nurse?.name ?? dict.dash.patient.nurse : bundle.patients.get(row.patient_id) ?? dict.dash.nurse.client;
        const counterpartId = requester ? nurse?.recipientId : row.patient_id;
        const started = row.start_date <= today;
        const shifts = (bundle.shifts.get(row.id) ?? []).filter((s) => s.status !== 'cancelled');
        const unit = (dict.enums.priceUnit as Record<string, string>)[row.rate_unit];

        return (
          <Card key={row.id} className="p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex items-center gap-1.5 font-semibold"><User className="h-4 w-4 text-brand-600" />{counterpart}</span>
                  <StatusBadge status={row.status} label={(dict.enums.bookingStatus as Record<string, string>)[row.status]} />
                  {!requester && bundle.nurses.get(row.nurse_id) && row.agency_id === userId && <span className="text-xs text-muted-foreground">· {nurse?.name}</span>}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatDateRange(row.start_date, row.end_date, locale)} · {(dict.enums.shift as Record<string, string>)[row.shift]}
                </p>
              </div>
              <div className="text-end">
                <p className="text-lg font-bold" dir="ltr">{formatUsd(row.total_usd)}</p>
                {row.rate_usd != null && <p className="text-xs text-muted-foreground" dir="ltr">{formatUsd(row.rate_usd)} {unit}</p>}
              </div>
            </div>
            {row.note && <p className="mt-3 rounded-lg bg-muted/60 px-3 py-2 text-sm text-muted-foreground">{row.note}</p>}

            {shifts.length > 0 && row.status !== 'rejected' && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-primary">{b.viewShifts} ({shifts.length})</summary>
                <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {shifts.slice(0, 14).map((s) => (
                    <li key={s.id} className="flex items-center justify-between rounded-lg border px-3 py-1.5 text-xs">
                      <span dir="ltr">{formatDateTime(s.starts_at, locale)} → {formatDateTime(s.ends_at, locale).split(',').pop()}</span>
                      <StatusBadge status={s.status} label={(dict.enums.shiftShort as Record<string, string>)[s.status]} />
                    </li>
                  ))}
                </ul>
              </details>
            )}

            <div className="mt-4 flex flex-wrap items-start gap-2">
              {!requester && row.status === 'pending' && (
                <>
                  <ActionButton action={respondToBookingAction.bind(null, row.id, true)} size="sm">{dict.dash.nurse.accept}</ActionButton>
                  <ActionButton action={respondToBookingAction.bind(null, row.id, false)} size="sm" variant="outline">{dict.dash.nurse.decline}</ActionButton>
                </>
              )}
              {row.status === 'accepted' && started && <ActionButton action={completeBookingAction.bind(null, row.id)} size="sm" variant="teal">{b.completeBooking}</ActionButton>}
              {(row.status === 'pending' || row.status === 'accepted') && (
                <ActionButton action={cancelBookingAction.bind(null, row.id)} size="sm" variant="ghost" confirm>{b.cancelBooking}</ActionButton>
              )}
              {counterpartId && (
                <Link href={href(locale, `/dashboard/messages?with=${counterpartId}`)} className={buttonVariants({ size: 'sm', variant: 'outline' })}>
                  <MessageSquare className="h-4 w-4" />{requester ? b.contactNurse : dict.nav.messages}
                </Link>
              )}
              {requester && nurse && <Link href={href(locale, `/nurses/${row.nurse_id}`)} className={buttonVariants({ size: 'sm', variant: 'ghost' })}>{dict.nurses.viewProfile}</Link>}
            </div>

            {requester && row.status === 'completed' && (
              <div className="mt-4 border-t pt-4">
                {bundle.reviewed.has(row.id) ? <p className="text-sm font-medium text-emerald-700">✓ {b.reviewed}</p> : <ReviewForm bookingId={row.id} />}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
