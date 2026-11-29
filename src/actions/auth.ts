'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { fail, ok, type ActionResult } from '@/lib/action';
import { parse, refresh, actionContext } from '@/lib/action-utils';
import { accountSchema, forgotSchema, loginSchema, registerSchema, resetSchema } from '@/lib/validation';
import { normalizePhone } from '@/lib/phone';
import { href, isLocale, type Locale } from '@/lib/i18n/config';
import { safeNext } from '@/lib/utils';

async function siteUrl(): Promise<string> {
  const env = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '');
  if (env) return env;
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

export async function loginAction(values: unknown, locale: Locale, next?: string): Promise<ActionResult<{ redirectTo: string }>> {
  if (!isSupabaseConfigured()) return fail('generic');
  const p = parse(loginSchema, values);
  if (!p.ok) return p.result;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: p.data.email, password: p.data.password });
  if (error || !data.user) return fail('invalid_login');
  const { data: profile } = await supabase.from('profiles').select('role, status').eq('id', data.user.id).maybeSingle();
  if (!profile || profile.status !== 'active') {
    await supabase.auth.signOut();
    return fail('account_suspended');
  }
  refresh();
  return ok({ redirectTo: safeNext(next, href(locale, `/dashboard/${profile.role}`)) });
}

export async function registerAction(values: unknown, locale: Locale): Promise<ActionResult<{ needsConfirmation: boolean }>> {
  if (!isSupabaseConfigured()) return fail('generic');
  const p = parse(registerSchema, values);
  if (!p.ok) return p.result;
  const v = p.data;
  const supabase = await createClient();
  const base = await siteUrl();
  const { data, error } = await supabase.auth.signUp({
    email: v.email,
    password: v.password,
    options: {
      emailRedirectTo: `${base}/auth/callback?next=${encodeURIComponent(href(locale, '/dashboard'))}`,
      data: { role: v.role, full_name: v.full_name, agency_name: v.agency_name, phone: normalizePhone(v.phone) ?? '', locale },
    },
  });
  if (error) {
    if (/registered|already/i.test(error.message)) return fail('email_taken');
    if (/password/i.test(error.message)) return fail('validation', { password: 'passwordStrength' });
    return fail('generic');
  }
  // Supabase returns an obfuscated user (no identities) when the email already exists
  if (data.user && data.user.identities && data.user.identities.length === 0) return fail('email_taken');
  refresh();
  return ok({ needsConfirmation: !data.session });
}

export async function logoutAction(locale: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  refresh();
  redirect(href(isLocale(locale) ? locale : 'en', '/'));
}

export async function forgotPasswordAction(values: unknown, locale: Locale): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return fail('generic');
  const p = parse(forgotSchema, values);
  if (!p.ok) return p.result;
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(p.data.email, {
    redirectTo: `${await siteUrl()}/auth/callback?next=${encodeURIComponent(href(locale, '/reset-password'))}`,
  });
  return ok(); // identical response whether or not the account exists
}

export async function resetPasswordAction(values: unknown): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return fail('generic');
  const p = parse(resetSchema, values);
  if (!p.ok) return p.result;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return fail('unauthorized');
  const { error } = await supabase.auth.updateUser({ password: p.data.password });
  if (error) return fail(/different|same/i.test(error.message) ? 'validation' : 'generic', { password: 'passwordStrength' });
  return ok();
}

export async function updateAccountAction(values: unknown): Promise<ActionResult> {
  const c = await actionContext();
  if (!c) return fail('unauthorized');
  const p = parse(accountSchema, values);
  if (!p.ok) return p.result;
  const { error } = await c.supabase
    .from('profiles')
    .update({ full_name: p.data.full_name, phone: normalizePhone(p.data.phone), locale: p.data.locale })
    .eq('id', c.session.userId);
  if (error) return fail('generic');
  refresh();
  return ok();
}
