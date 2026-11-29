'use server';

import { z } from 'zod';
import { fail, fromDbError, ok, type ActionResult } from '@/lib/action';
import { actionContext, parse, refresh } from '@/lib/action-utils';
import { agencyProfileSchema, intOrNull } from '@/lib/validation';

const idSchema = z.string().uuid();

export async function saveAgencyProfileAction(values: unknown): Promise<ActionResult> {
  const c = await actionContext(['agency']);
  if (!c) return fail('forbidden');
  const p = parse(agencyProfileSchema, values);
  if (!p.ok) return p.result;
  const v = p.data;
  const { error } = await c.supabase
    .from('agency_profiles')
    .update({ agency_name: v.agency_name, description: v.description || null, governorate_id: intOrNull(v.governorate_id), city_id: intOrNull(v.city_id) })
    .eq('id', c.session.userId);
  if (error) return fromDbError(error);
  await c.supabase.from('agency_private').upsert({ agency_id: c.session.userId, license_number: v.license_number || null });
  refresh();
  return ok();
}

export async function requestAgencyVerificationAction(): Promise<ActionResult> {
  const c = await actionContext(['agency']);
  if (!c) return fail('forbidden');
  const { error } = await c.supabase.from('agency_profiles').update({ verification_status: 'pending' }).eq('id', c.session.userId);
  if (error) return fromDbError(error);
  refresh();
  return ok();
}

/** Agency creates a nurse profile that it manages itself. */
export async function createAgencyNurseAction(name: string): Promise<ActionResult<{ id: string }>> {
  const c = await actionContext(['agency']);
  if (!c) return fail('forbidden');
  const display = name.trim().replace(/[<>]/g, '');
  if (display.length < 2 || display.length > 120) return fail('validation', { display_name: 'nameShort' });
  const { data, error } = await c.supabase
    .from('nurse_profiles')
    .insert({ agency_id: c.session.userId, display_name: display })
    .select('id')
    .single();
  if (error || !data) return fromDbError(error);
  refresh();
  return ok({ id: data.id as string });
}

export async function deleteAgencyNurseAction(id: string): Promise<ActionResult> {
  const c = await actionContext(['agency']);
  if (!c || !idSchema.safeParse(id).success) return fail('forbidden');
  const { data: certs } = await c.supabase.from('certificates').select('file_path').eq('nurse_id', id);
  const { data, error } = await c.supabase.from('nurse_profiles').delete().eq('id', id).eq('agency_id', c.session.userId).is('user_id', null).select('id');
  if (error) return error.code === '23503' ? fail('invalid_state') : fromDbError(error); // has bookings → cannot delete
  if (!data?.length) return fail('forbidden');
  const paths = (certs ?? []).map((r) => r.file_path as string);
  if (paths.length) await c.supabase.storage.from('certificates').remove(paths);
  refresh();
  return ok();
}
