import type { Dictionary } from '@/lib/i18n/get-dictionary';

export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; code: string; fields?: Record<string, string> };

export const ok = <T = undefined>(data?: T): ActionResult<T> => ({ ok: true, data });
export const fail = (code: string, fields?: Record<string, string>): ActionResult<never> => ({ ok: false, code, fields });

/**
 * Convert a Postgres / PostgREST error into a stable error code.
 * Our database functions raise messages like "schedule_conflict: you already have…"
 */
export function fromDbError(error: { message?: string; code?: string } | null | undefined): ActionResult<never> {
  if (!error) return fail('generic');
  const m = /^([a-z_]+):/.exec(error.message ?? '');
  if (m) return fail(m[1]);
  if (error.code === '42501' || /row-level security/i.test(error.message ?? '')) return fail('forbidden');
  if (error.code === '23505') return fail('unique_violation');
  if (error.code === '23514') return fail('invalid_state');
  if (process.env.NODE_ENV !== 'production') console.error('[db error]', error);
  return fail('generic');
}

export function errorText(dict: Dictionary, code: string): string {
  const codes = dict.errors.codes as Record<string, string>;
  return codes[code] ?? dict.errors.generic;
}

export function validationText(dict: Dictionary, code: string | undefined): string {
  if (!code) return '';
  const v = dict.validation as Record<string, string>;
  return v[code] ?? code;
}
