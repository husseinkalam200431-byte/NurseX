'use server';

import { z } from 'zod';
import { fail, fromDbError, ok, type ActionResult } from '@/lib/action';
import { actionContext, refresh } from '@/lib/action-utils';

const schema = z.object({ password: z.string().min(1).max(200), confirm: z.string() });

/**
 * Permanently delete the signed-in user's account (personal data erased/anonymised in the database).
 * Safeguards: password re-entry + typed confirmation, blocked while bookings are pending/accepted,
 * private patient details are retained for the admin-set retention period (never deleted here).
 * No service-role key is used: the work happens inside the database function delete_my_account().
 */
export async function deleteAccountAction(values: unknown): Promise<ActionResult<{ mode: string }>> {
  const c = await actionContext();
  if (!c) return fail('unauthorized');
  const p = schema.safeParse(values);
  if (!p.success || p.data.confirm !== 'DELETE') return fail('confirmation_required');

  // 1. Re-authenticate (protects against a hijacked open session)
  const { error: authErr } = await c.supabase.auth.signInWithPassword({ email: c.session.email, password: p.data.password });
  if (authErr) return fail('invalid_login');

  // 2. Refuse early if anything still depends on this account
  const { data: blockers, error: bErr } = await c.supabase.rpc('account_deletion_blockers');
  if (bErr) return fromDbError(bErr);
  if (Array.isArray(blockers) && blockers.length > 0) return fail('deletion_blocked');

  // 3. Remove uploaded files (certificates are private documents; avatars/logos are public images)
  const uid = c.session.userId;
  const { data: nurses } = await c.supabase.from('nurse_profiles').select('id').or(`user_id.eq.${uid},agency_id.eq.${uid}`);
  const nurseIds = (nurses ?? []).map((n: { id: string }) => n.id);
  if (nurseIds.length) {
    const { data: certs } = await c.supabase.from('certificates').select('file_path').in('nurse_id', nurseIds);
    const paths = (certs ?? []).map((x: { file_path: string }) => x.file_path).filter(Boolean);
    if (paths.length) await c.supabase.storage.from('certificates').remove(paths);
  }
  const { data: avatars } = await c.supabase.storage.from('avatars').list(uid, { limit: 100 });
  if (avatars?.length) await c.supabase.storage.from('avatars').remove(avatars.map((f) => `${uid}/${f.name}`));

  // 4. Erase / anonymise in the database
  const { data, error } = await c.supabase.rpc('delete_my_account', { p_confirm: 'DELETE' });
  if (error) return fromDbError(error);

  await c.supabase.auth.signOut();
  refresh();
  return ok({ mode: (data as { mode?: string } | null)?.mode ?? 'anonymised' });
}
