'use server';

import { randomUUID } from 'crypto';
import { z } from 'zod';
import { fail, fromDbError, ok, type ActionResult } from '@/lib/action';
import { actionContext, formToObject, mimeFor, parse, refresh, sniffFile } from '@/lib/action-utils';
import { availabilitySchema, certificateMetaSchema, intOrNull, num, nurseProfileSchema, supervisionSchema } from '@/lib/validation';

const idSchema = z.string().uuid();
const MAX_CERT = 5 * 1024 * 1024;
const MAX_AVATAR = 2 * 1024 * 1024;

/** Save a nurse profile. RLS lets only the nurse, the managing agency, or an admin update it. */
export async function saveNurseProfileAction(nurseId: string, specs: number[], values: unknown): Promise<ActionResult> {
  const c = await actionContext(['nurse', 'agency', 'admin']);
  if (!c || !idSchema.safeParse(nurseId).success) return fail('forbidden');
  const p = parse(nurseProfileSchema, values);
  if (!p.ok) return p.result;
  const v = p.data;
  const { data, error } = await c.supabase
    .from('nurse_profiles')
    .update({
      display_name: v.display_name, headline: v.headline || null, bio: v.bio || null, gender: v.gender || null,
      years_experience: intOrNull(v.years_experience) ?? 0, education: v.education || null,
      languages: v.languages.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10),
      governorate_id: intOrNull(v.governorate_id), city_id: intOrNull(v.city_id),
      hourly_rate_usd: num(v.hourly_rate_usd), shift_rate_usd: num(v.shift_rate_usd), daily_rate_usd: num(v.daily_rate_usd),
    })
    .eq('id', nurseId)
    .select('id');
  if (error) return fromDbError(error);
  if (!data?.length) return fail('forbidden');

  await c.supabase.from('nurse_private').upsert({ nurse_id: nurseId, license_number: v.license_number || null });

  const wanted = Array.from(new Set(specs.filter((n) => Number.isInteger(n) && n > 0))).slice(0, 12);
  await c.supabase.from('nurse_specializations').delete().eq('nurse_id', nurseId);
  if (wanted.length) {
    const { error: e2 } = await c.supabase.from('nurse_specializations').insert(wanted.map((id) => ({ nurse_id: nurseId, specialization_id: id })));
    if (e2) return fromDbError(e2);
  }
  refresh();
  return ok();
}

export async function setNurseFlagAction(nurseId: string, flag: 'is_published' | 'accepting_bookings', value: boolean): Promise<ActionResult> {
  const c = await actionContext(['nurse', 'agency']);
  if (!c || !idSchema.safeParse(nurseId).success || !['is_published', 'accepting_bookings'].includes(flag)) return fail('forbidden');
  const { data, error } = await c.supabase.from('nurse_profiles').update({ [flag]: value }).eq('id', nurseId).select('id');
  if (error) return fromDbError(error);
  if (!data?.length) return fail('forbidden');
  refresh();
  return ok();
}

export async function requestNurseVerificationAction(nurseId: string): Promise<ActionResult> {
  const c = await actionContext(['nurse', 'agency']);
  if (!c || !idSchema.safeParse(nurseId).success) return fail('forbidden');
  // A profile cannot be submitted for review without a professional category (documents are checked by the admin).
  const { data: row } = await c.supabase.from('nurse_profiles').select('category_id').eq('id', nurseId).maybeSingle();
  if (!row) return fail('forbidden');
  if (!row.category_id) return fail('category_required');
  const { data, error } = await c.supabase.from('nurse_profiles').update({ verification_status: 'pending' }).eq('id', nurseId).select('id');
  if (error) return fromDbError(error);
  if (!data?.length) return fail('forbidden');
  refresh();
  return ok();
}

/* ---------- availability ---------- */
export async function addAvailabilityAction(nurseId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await actionContext(['nurse', 'agency']);
  if (!c || !idSchema.safeParse(nurseId).success) return fail('forbidden');
  const p = parse(availabilitySchema, formToObject(fd));
  if (!p.ok) return p.result;
  const { error } = await c.supabase.from('nurse_availability').insert({ nurse_id: nurseId, ...p.data });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function removeAvailabilityAction(id: string): Promise<ActionResult> {
  const c = await actionContext(['nurse', 'agency']);
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const { error } = await c.supabase.from('nurse_availability').delete().eq('id', id);
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

/* ---------- certificates (private bucket) ---------- */
export async function uploadCertificateAction(nurseId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await actionContext(['nurse', 'agency']);
  if (!c || !idSchema.safeParse(nurseId).success) return fail('forbidden');
  const meta = parse(certificateMetaSchema, formToObject(fd));
  if (!meta.ok) return meta.result;
  const file = fd.get('file');
  if (!(file instanceof File) || file.size === 0) return fail('validation', { file: 'required' });
  if (file.size > MAX_CERT) return fail('file_size');
  const kind = await sniffFile(file);
  if (!kind) return fail('file_type');

  const path = `${nurseId}/${randomUUID()}.${kind}`;
  const { error: upErr } = await c.supabase.storage.from('certificates').upload(path, file, { contentType: mimeFor[kind], upsert: false });
  if (upErr) return fail(/row-level|policy|unauthorized/i.test(upErr.message) ? 'forbidden' : 'generic');

  const m = meta.data;
  const { error } = await c.supabase.from('certificates').insert({
    nurse_id: nurseId, kind: m.kind, title: m.title, issuer: m.issuer || null,
    issued_on: m.issued_on || null, expires_on: m.expires_on || null, document_number: m.document_number || null, file_path: path,
  });
  if (error) {
    await c.supabase.storage.from('certificates').remove([path]);
    return fromDbError(error);
  }
  refresh();
  return ok();
}

export async function deleteCertificateAction(id: string): Promise<ActionResult> {
  const c = await actionContext(['nurse', 'agency']);
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const { data: cert } = await c.supabase.from('certificates').select('file_path').eq('id', id).maybeSingle();
  if (!cert) return fail('forbidden');
  const { data, error } = await c.supabase.from('certificates').delete().eq('id', id).select('id');
  if (error) return fromDbError(error);
  if (!data?.length) return fail('forbidden');
  await c.supabase.storage.from('certificates').remove([cert.file_path as string]);
  refresh();
  return ok();
}

/* ---------- avatar / logo (public bucket, own folder) ---------- */
export async function uploadAvatarAction(target: { kind: 'nurse' | 'agency'; id: string }, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await actionContext(['nurse', 'agency']);
  if (!c || !idSchema.safeParse(target.id).success) return fail('forbidden');
  const file = fd.get('file');
  if (!(file instanceof File) || file.size === 0) return fail('validation', { file: 'required' });
  if (file.size > MAX_AVATAR) return fail('file_size');
  const kind = await sniffFile(file);
  if (!kind || kind === 'pdf') return fail('file_type');

  const path = `${c.session.userId}/${randomUUID()}.${kind}`;
  const { error: upErr } = await c.supabase.storage.from('avatars').upload(path, file, { contentType: mimeFor[kind], upsert: false });
  if (upErr) return fail('generic');
  const { data: pub } = c.supabase.storage.from('avatars').getPublicUrl(path);

  const table = target.kind === 'nurse' ? 'nurse_profiles' : 'agency_profiles';
  const column = target.kind === 'nurse' ? 'avatar_url' : 'logo_url';
  const { data, error } = await c.supabase.from(table).update({ [column]: pub.publicUrl }).eq('id', target.id).select('id');
  if (error || !data?.length) {
    await c.supabase.storage.from('avatars').remove([path]);
    return error ? fromDbError(error) : fail('forbidden');
  }
  refresh();
  return ok();
}

/* ---------- professional category, eligibility and supervision ---------- */
/** Choose the professional category. The database rejects inactive categories and sends a verified profile back to review. */
export async function setNurseCategoryAction(nurseId: string, categoryId: number): Promise<ActionResult> {
  const c = await actionContext(['nurse', 'agency']);
  if (!c || !idSchema.safeParse(nurseId).success || !Number.isInteger(categoryId) || categoryId <= 0) return fail('forbidden');
  const { data, error } = await c.supabase.from('nurse_profiles').update({ category_id: categoryId }).eq('id', nurseId).select('id');
  if (error) return fromDbError(error);
  if (!data?.length) return fail('forbidden');
  refresh();
  return ok();
}

/** Declare non-Lebanese status. The profile stays pending/unbookable until an administrator verifies eligibility. It cannot be undone by the user. */
export async function declareNonLebaneseAction(nurseId: string): Promise<ActionResult> {
  const c = await actionContext(['nurse', 'agency']);
  if (!c || !idSchema.safeParse(nurseId).success) return fail('forbidden');
  const { data, error } = await c.supabase.from('nurse_private').update({ is_non_lebanese: true }).eq('nurse_id', nurseId).select('nurse_id');
  if (error) return fromDbError(error);
  if (!data?.length) {
    const { error: e2 } = await c.supabase.from('nurse_private').insert({ nurse_id: nurseId, is_non_lebanese: true });
    if (e2) return fromDbError(e2);
  }
  refresh();
  return ok();
}

export async function requestSupervisionAction(nurseId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await actionContext(['nurse', 'agency']);
  if (!c || !idSchema.safeParse(nurseId).success) return fail('forbidden');
  const p = parse(supervisionSchema, formToObject(fd));
  if (!p.ok) return p.result;
  const v = p.data;
  const { error } = await c.supabase.from('supervision_arrangements').insert({
    nurse_id: nurseId, supervisor_type: v.supervisor_type, supervisor_name: v.supervisor_name,
    supervisor_license_ref: v.supervisor_license_ref || null, starts_on: v.starts_on || null, ends_on: v.ends_on || null,
  });
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

export async function endSupervisionAction(id: string): Promise<ActionResult> {
  const c = await actionContext(['nurse', 'agency']);
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const { data, error } = await c.supabase.from('supervision_arrangements').update({ status: 'ended' }).eq('id', id).select('id');
  if (error) return fromDbError(error);
  if (!data?.length) return fail('forbidden');
  refresh();
  return ok();
}
