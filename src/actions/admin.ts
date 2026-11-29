'use server';

import { z } from 'zod';
import { fail, fromDbError, ok, type ActionResult } from '@/lib/action';
import { actionContext, formToObject, parse, refresh } from '@/lib/action-utils';
import { eligibilitySchema, locationSchema, noteSchema, scopeRuleSchema, suspensionSchema } from '@/lib/validation';

const idSchema = z.string().uuid();
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
const admin = () => actionContext(['admin']);
const in30Days = () => new Date(Date.now() + 30 * 86_400_000).toISOString();

/** Approve/reject a nurse or agency verification. The note is kept only on rejection so it never appears on public rows. */
export async function reviewVerificationAction(kind: 'nurse' | 'agency', id: string, approve: boolean, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await admin();
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const n = parse(noteSchema, formToObject(fd));
  if (!n.ok) return n.result;
  const table = kind === 'nurse' ? 'nurse_profiles' : 'agency_profiles';
  const { error } = await c.supabase.from(table)
    .update({ verification_status: approve ? 'verified' : 'rejected', verification_note: approve ? null : n.data.note || null })
    .eq('id', id);
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function reviewCertificateAction(id: string, approve: boolean, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await admin();
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const n = parse(noteSchema, formToObject(fd));
  if (!n.ok) return n.result;
  const { error } = await c.supabase.from('certificates').update({ status: approve ? 'approved' : 'rejected', review_note: n.data.note || null }).eq('id', id);
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function reviewCaseAction(id: string, approve: boolean, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await admin();
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const n = parse(noteSchema, formToObject(fd));
  if (!n.ok) return n.result;
  const { error } = await c.supabase.from('nursing_cases').update({ status: approve ? 'open' : 'rejected', admin_note: n.data.note || null }).eq('id', id).eq('status', 'pending_review');
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function setUserStatusAction(id: string, status: 'active' | 'suspended'): Promise<ActionResult> {
  const c = await admin();
  if (!c || !idSchema.safeParse(id).success || id === c.session.userId) return fail('forbidden');
  const { error } = await c.supabase.from('profiles').update({ status }).eq('id', id);
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function setFeaturedAction(table: 'nursing_cases' | 'nurse_profiles' | 'agency_profiles', id: string, on: boolean): Promise<ActionResult> {
  const c = await admin();
  if (!c || !idSchema.safeParse(id).success || !['nursing_cases', 'nurse_profiles', 'agency_profiles'].includes(table)) return fail('forbidden');
  const { error } = await c.supabase.from(table).update({ featured_until: on ? in30Days() : null }).eq('id', id);
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function adminCancelBookingAction(id: string): Promise<ActionResult> {
  const c = await admin();
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const { error } = await c.supabase.from('bookings').update({ status: 'cancelled' }).eq('id', id).in('status', ['pending', 'accepted']);
  if (error) return fromDbError(error);
  await c.supabase.from('shifts').update({ status: 'cancelled' }).eq('booking_id', id).eq('status', 'scheduled');
  refresh();
  return ok();
}

export async function updateReportAction(id: string, status: 'investigating' | 'resolved' | 'dismissed', _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await admin();
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const n = parse(noteSchema, formToObject(fd));
  if (!n.ok) return n.result;
  const { error } = await c.supabase.from('reports').update({ status, admin_note: n.data.note || null, resolved_by: status === 'investigating' ? null : c.session.userId }).eq('id', id);
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function markContactHandledAction(id: string): Promise<ActionResult> {
  const c = await admin();
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const { error } = await c.supabase.from('contact_messages').update({ handled: true }).eq('id', id);
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

/* ---------- locations & specializations ---------- */
export async function addGovernorateAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await admin();
  if (!c) return fail('forbidden');
  const p = parse(locationSchema, formToObject(fd));
  if (!p.ok) return p.result;
  const slug = p.data.slug || slugify(p.data.name_en);
  if (slug.length < 2) return fail('validation', { name_en: 'invalid' });
  const { error } = await c.supabase.from('governorates').insert({ slug, name_en: p.data.name_en, name_ar: p.data.name_ar });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function addCityAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await admin();
  if (!c) return fail('forbidden');
  const p = parse(locationSchema, formToObject(fd));
  const gov = Number(fd.get('governorate_id'));
  if (!p.ok) return p.result;
  if (!Number.isInteger(gov) || gov <= 0) return fail('validation', { governorate_id: 'required' });
  const { error } = await c.supabase.from('cities').insert({ governorate_id: gov, name_en: p.data.name_en, name_ar: p.data.name_ar });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function addSpecializationAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await admin();
  if (!c) return fail('forbidden');
  const p = parse(locationSchema, formToObject(fd));
  if (!p.ok) return p.result;
  const slug = p.data.slug || slugify(p.data.name_en);
  if (slug.length < 2) return fail('validation', { name_en: 'invalid' });
  const { error } = await c.supabase.from('specializations').insert({ slug, name_en: p.data.name_en, name_ar: p.data.name_ar });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function toggleActiveAction(table: 'governorates' | 'cities' | 'specializations', id: number, active: boolean): Promise<ActionResult> {
  const c = await admin();
  if (!c || !Number.isInteger(id) || !['governorates', 'cities', 'specializations'].includes(table)) return fail('forbidden');
  const { error } = await c.supabase.from(table).update({ active }).eq('id', id);
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

/** Only the case-approval switch is editable. Payments, commission, subscriptions and featured listings stay off until the owner approves. */
export async function setCasesRequireApprovalAction(value: boolean): Promise<ActionResult> {
  const c = await admin();
  if (!c) return fail('forbidden');
  const { error } = await c.supabase.from('platform_settings').upsert({ key: 'cases_require_approval', value, updated_at: new Date().toISOString() });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

/** Admin sets how long private patient details of closed cases are kept (30–3650 days, enforced by the database). */
export async function setRetentionDaysAction(days: number): Promise<ActionResult> {
  const c = await admin();
  if (!c) return fail('forbidden');
  if (!Number.isInteger(days)) return fail('invalid_retention');
  const { error } = await c.supabase.rpc('set_retention_days', { p_days: days });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

/** Applies the retention period. dryRun only counts what would be removed. */
export async function purgeRetentionAction(dryRun: boolean): Promise<ActionResult<{ retention_days: number; details_purged: number; shells_removed: number; dry_run: boolean }>> {
  const c = await admin();
  if (!c) return fail('forbidden');
  const { data, error } = await c.supabase.rpc('purge_case_private_details', { p_dry_run: dryRun });
  if (error) return fromDbError(error);
  refresh();
  return ok(data as { retention_days: number; details_purged: number; shells_removed: number; dry_run: boolean });
}

/* ---------- professional categories: suspension, eligibility, supervision, scope rules, maintenance ---------- */
export async function suspendProfessionalAction(nurseId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await admin();
  if (!c || !idSchema.safeParse(nurseId).success) return fail('forbidden');
  const p = parse(suspensionSchema, formToObject(fd));
  if (!p.ok) return p.result;
  const { error } = await c.supabase.rpc('admin_set_suspension', { p_nurse: nurseId, p_suspend: true, p_reason: p.data.reason });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function reinstateProfessionalAction(nurseId: string): Promise<ActionResult> {
  const c = await admin();
  if (!c || !idSchema.safeParse(nurseId).success) return fail('forbidden');
  const { error } = await c.supabase.rpc('admin_set_suspension', { p_nurse: nurseId, p_suspend: false, p_reason: null });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function setEligibilityAction(nurseId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await admin();
  if (!c || !idSchema.safeParse(nurseId).success) return fail('forbidden');
  const p = parse(eligibilitySchema, formToObject(fd));
  if (!p.ok) return p.result;
  const { error } = await c.supabase.rpc('admin_set_eligibility', { p_nurse: nurseId, p_status: p.data.status, p_note: p.data.note || null });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function reviewSupervisionAction(id: string, approve: boolean, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await admin();
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const n = parse(noteSchema, formToObject(fd));
  if (!n.ok) return n.result;
  const { error } = await c.supabase.from('supervision_arrangements').update({ status: approve ? 'approved' : 'rejected', review_note: n.data.note || null }).eq('id', id).eq('status', 'pending');
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

/** Change a scope rule. Anything other than UNSET needs a written source and a confirmation date (enforced here and in the database). */
export async function updateScopeRuleAction(ruleId: number, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await admin();
  if (!c || !Number.isInteger(ruleId) || ruleId <= 0) return fail('forbidden');
  const p = parse(scopeRuleSchema, formToObject(fd));
  if (!p.ok) return p.result;
  const v = p.data;
  const unset = v.independent_home_care === 'unset';
  const { data, error } = await c.supabase.from('category_scope_rules').update({
    independent_home_care: v.independent_home_care,
    source_note: unset ? null : v.source_note, confirmed_by: unset ? null : v.confirmed_by || null, confirmed_on: unset ? null : v.confirmed_on || null,
  }).eq('id', ruleId).select('id');
  if (error) return fromDbError(error);
  if (!data?.length) return fail('forbidden');
  refresh();
  return ok();
}

export async function requireCategoriesAction(): Promise<ActionResult<{ count: number }>> {
  const c = await admin();
  if (!c) return fail('forbidden');
  const { data, error } = await c.supabase.rpc('admin_require_categories');
  if (error) return fromDbError(error);
  refresh();
  return ok({ count: Number(data ?? 0) });
}

export async function expiryCheckAction(dryRun: boolean): Promise<ActionResult<{ count: number }>> {
  const c = await admin();
  if (!c) return fail('forbidden');
  const { data, error } = await c.supabase.rpc('expire_professional_documents', { p_dry_run: dryRun });
  if (error) return fromDbError(error);
  refresh();
  return ok({ count: Number(data ?? 0) });
}
