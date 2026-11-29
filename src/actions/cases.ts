'use server';

import { z } from 'zod';
import { fail, fromDbError, ok, type ActionResult } from '@/lib/action';
import { actionContext, parse, refresh } from '@/lib/action-utils';
import { applySchema, caseEditSchema, caseSchema, num } from '@/lib/validation';
import { normalizePhone } from '@/lib/phone';

const idSchema = z.string().uuid();

/** Patient or agency publishes a case. Public listing + private details are stored separately, atomically. */
export async function createCaseAction(values: unknown): Promise<ActionResult<{ id: string; status: string }>> {
  const c = await actionContext(['patient', 'agency']);
  if (!c) return fail('forbidden');
  const p = parse(caseSchema, values);
  if (!p.ok) return p.result;
  const v = p.data;
  const { data: id, error } = await c.supabase.rpc('create_nursing_case', {
    p_case: {
      title: v.title, care_summary: v.care_summary, specialization_id: v.specialization_id, patient_age_group: v.patient_age_group,
      patient_gender: v.patient_gender, governorate_id: v.governorate_id, city_id: v.city_id, start_date: v.start_date,
      duration_days: v.duration_days, shift: v.shift, hours_per_day: v.hours_per_day, budget_min_usd: v.budget_min_usd,
      budget_max_usd: v.budget_max_usd, price_unit: v.price_unit, preferred_gender: v.preferred_gender,
    },
    p_private: {
      patient_name: v.patient_name, patient_age: v.patient_age, condition: v.condition, care_needs: v.care_needs,
      medical_notes: v.medical_notes, address: v.address, contact_phone: normalizePhone(v.contact_phone) ?? '',
    },
  });
  if (error || !id) return fromDbError(error);
  const { data: row } = await c.supabase.from('nursing_cases').select('status').eq('id', id).maybeSingle();
  refresh();
  return ok({ id: id as string, status: (row?.status as string) ?? 'pending_review' });
}

/** Owner edits a pending/open case and its private details. The database enforces ownership, locked statuses and re-review of material edits. */
export async function updateCaseAction(id: string, values: unknown): Promise<ActionResult<{ id: string; status: string }>> {
  const c = await actionContext(['patient', 'agency']);
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const p = parse(caseEditSchema, values);
  if (!p.ok) return p.result;
  const v = p.data;
  const { error } = await c.supabase.rpc('update_nursing_case', {
    p_id: id,
    p_case: {
      title: v.title, care_summary: v.care_summary, specialization_id: v.specialization_id, patient_age_group: v.patient_age_group,
      patient_gender: v.patient_gender, governorate_id: v.governorate_id, city_id: v.city_id, start_date: v.start_date,
      duration_days: v.duration_days, shift: v.shift, hours_per_day: v.hours_per_day, budget_min_usd: v.budget_min_usd,
      budget_max_usd: v.budget_max_usd, price_unit: v.price_unit, preferred_gender: v.preferred_gender,
    },
    p_private: {
      patient_name: v.patient_name, patient_age: v.patient_age, condition: v.condition, care_needs: v.care_needs,
      medical_notes: v.medical_notes, address: v.address, contact_phone: normalizePhone(v.contact_phone) ?? '',
    },
  });
  if (error) return fromDbError(error);
  const { data: row } = await c.supabase.from('nursing_cases').select('status').eq('id', id).maybeSingle();
  refresh();
  return ok({ id, status: (row?.status as string) ?? 'pending_review' });
}

export async function cancelCaseAction(id: string): Promise<ActionResult> {
  const c = await actionContext(['patient', 'agency']);
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const { data, error } = await c.supabase.from('nursing_cases').update({ status: 'cancelled' }).eq('id', id).eq('owner_id', c.session.userId).select('id');
  if (error) return fromDbError(error);
  if (!data?.length) return fail('forbidden');
  refresh();
  return ok();
}

export async function acceptApplicationAction(id: string): Promise<ActionResult> {
  const c = await actionContext(['patient', 'agency']);
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const { error } = await c.supabase.rpc('accept_application', { p_application: id });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function rejectApplicationAction(id: string): Promise<ActionResult> {
  const c = await actionContext(['patient', 'agency']);
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const { error } = await c.supabase.rpc('reject_application', { p_application: id });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function assignNurseAction(caseId: string, nurseId: string): Promise<ActionResult> {
  const c = await actionContext(['agency']);
  if (!c || !idSchema.safeParse(caseId).success || !idSchema.safeParse(nurseId).success) return fail('forbidden');
  const { error } = await c.supabase.rpc('assign_nurse_to_case', { p_case: caseId, p_nurse: nurseId });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

/** Nurse (or an agency on behalf of one of its nurses) applies to an open case. */
export async function applyToCaseAction(values: unknown): Promise<ActionResult> {
  const c = await actionContext(['nurse', 'agency']);
  if (!c) return fail('forbidden');
  const p = parse(applySchema, values);
  if (!p.ok) return p.result;
  const v = p.data;
  const rate = num(v.proposed_rate_usd);
  const { error } = await c.supabase.from('applications').insert({
    case_id: v.case_id, nurse_id: v.nurse_id, message: v.message || null,
    proposed_rate_usd: rate, proposed_unit: rate === null ? null : v.proposed_unit,
  });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function withdrawApplicationAction(id: string): Promise<ActionResult> {
  const c = await actionContext(['nurse', 'agency']);
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const { error } = await c.supabase.rpc('withdraw_application', { p_application: id });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

