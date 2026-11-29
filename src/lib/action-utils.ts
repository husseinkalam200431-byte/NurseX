import { revalidatePath } from 'next/cache';
import type { ZodTypeAny, z } from 'zod';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { getSession, type Role } from '@/lib/auth';
import { fail, type ActionResult } from '@/lib/action';
import { zodFields } from '@/lib/validation';

/** Authenticated, active user + RLS-bound Supabase client, or null. */
export async function actionContext(roles?: Role[]) {
  if (!isSupabaseConfigured()) return null;
  const session = await getSession();
  if (!session || session.profile.status !== 'active') return null;
  if (roles && !roles.includes(session.profile.role)) return null;
  const supabase = await createClient();
  return { supabase, session };
}

export const refresh = () => revalidatePath('/', 'layout');

export function parse<S extends ZodTypeAny>(schema: S, input: unknown): { ok: true; data: z.output<S> } | { ok: false; result: ActionResult<never> } {
  const r = schema.safeParse(input);
  if (r.success) return { ok: true, data: r.data };
  return { ok: false, result: fail('validation', zodFields(r.error)) };
}

export function formToObject(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  fd.forEach((v, k) => { if (typeof v === 'string') out[k] = v; });
  return out;
}

/** Verify a file's real type from its first bytes (never trust the browser-provided MIME type). */
export async function sniffFile(file: File): Promise<'pdf' | 'jpg' | 'png' | 'webp' | null> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const hex = (i: number, n: number) => Array.from(b.slice(i, i + n)).map((x) => x.toString(16).padStart(2, '0')).join('');
  if (hex(0, 4) === '25504446') return 'pdf';
  if (hex(0, 3) === 'ffd8ff') return 'jpg';
  if (hex(0, 4) === '89504e47') return 'png';
  if (hex(0, 4) === '52494646' && hex(8, 4) === '57454250') return 'webp';
  return null;
}

export const mimeFor = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;
