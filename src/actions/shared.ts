'use server';

import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { fail, fromDbError, ok, type ActionResult } from '@/lib/action';
import { actionContext, parse, refresh } from '@/lib/action-utils';
import { bookingSchema, contactSchema, messageSchema, reportSchema, reviewSchema } from '@/lib/validation';
import { z } from 'zod';

const idSchema = z.string().uuid();

/* ---------- bookings (patient / agency requester) ---------- */
export async function createBookingAction(values: unknown): Promise<ActionResult<{ id: string }>> {
  const c = await actionContext(['patient', 'agency']);
  if (!c) return fail('forbidden');
  const p = parse(bookingSchema, values);
  if (!p.ok) return p.result;
  const v = p.data;
  const { data, error } = await c.supabase
    .from('bookings')
    .insert({
      patient_id: c.session.userId, nurse_id: v.nurse_id, start_date: v.start_date, end_date: v.end_date,
      shift: v.shift, rate_unit: v.rate_unit, note: v.note || null,
    })
    .select('id')
    .single();
  if (error || !data) return fromDbError(error);
  refresh();
  return ok({ id: data.id as string });
}

/* ---------- booking lifecycle (RPCs enforce who may do what) ---------- */
async function rpcBooking(fn: 'cancel_booking' | 'complete_booking', id: string): Promise<ActionResult> {
  const c = await actionContext();
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const { error } = await c.supabase.rpc(fn, { p_booking: id });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}
export async function cancelBookingAction(id: string) { return rpcBooking('cancel_booking', id); }
export async function completeBookingAction(id: string) { return rpcBooking('complete_booking', id); }

export async function respondToBookingAction(id: string, accept: boolean): Promise<ActionResult> {
  const c = await actionContext(['nurse', 'agency']);
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const { error } = await c.supabase.rpc('respond_to_booking', { p_booking: id, p_accept: accept });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

/* ---------- reviews ---------- */
export async function submitReviewAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await actionContext(['patient', 'agency']);
  if (!c) return fail('forbidden');
  const p = parse(reviewSchema, { booking_id: fd.get('booking_id'), rating: fd.get('rating'), comment: fd.get('comment') ?? '' });
  if (!p.ok) return p.result;
  const { error } = await c.supabase.from('reviews').insert({
    booking_id: p.data.booking_id, patient_id: c.session.userId, nurse_id: '00000000-0000-0000-0000-000000000000',
    rating: p.data.rating, comment: p.data.comment || null, reviewer_name: 'x', // nurse_id / reviewer_name are overwritten by a trigger
  });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

/* ---------- messages ---------- */
export async function sendMessageAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await actionContext();
  if (!c) return fail('unauthorized');
  const p = parse(messageSchema, { recipient_id: fd.get('recipient_id'), body: fd.get('body') });
  if (!p.ok) return p.result;
  const { error } = await c.supabase.from('messages').insert({ sender_id: c.session.userId, recipient_id: p.data.recipient_id, body: p.data.body });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

/* ---------- notifications ---------- */
export async function markNotificationsReadAction(): Promise<ActionResult> {
  const c = await actionContext();
  if (!c) return fail('unauthorized');
  await c.supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null).eq('user_id', c.session.userId);
  refresh();
  return ok();
}
export async function markNotificationReadAction(id: string): Promise<ActionResult> {
  const c = await actionContext();
  if (!c || !idSchema.safeParse(id).success) return fail('unauthorized');
  await c.supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).eq('user_id', c.session.userId);
  refresh();
  return ok();
}

/* ---------- reports & contact ---------- */
export async function submitReportAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await actionContext();
  if (!c) return fail('unauthorized');
  const p = parse(reportSchema, {
    target_type: fd.get('target_type'), target_id: fd.get('target_id'), reason: fd.get('reason'), details: fd.get('details') ?? '',
  });
  if (!p.ok) return p.result;
  const { error } = await c.supabase.from('reports').insert({
    reporter_id: c.session.userId, target_type: p.data.target_type, target_id: p.data.target_id, reason: p.data.reason, details: p.data.details || null,
  });
  if (error) return fromDbError(error);
  return ok();
}

export async function submitContactAction(values: unknown): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return fail('generic');
  const p = parse(contactSchema, values);
  if (!p.ok) return p.result;
  if (p.data.website) return ok(); // honeypot filled: pretend success
  const supabase = await createClient();
  const { error } = await supabase.from('contact_messages').insert({
    name: p.data.name, email: p.data.email, subject: p.data.subject || null, message: p.data.message,
  });
  if (error) return fail('generic');
  return ok();
}

