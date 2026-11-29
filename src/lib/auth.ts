import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import type { Locale } from '@/lib/i18n/config';
import { href } from '@/lib/i18n/config';

export type Role = 'patient' | 'nurse' | 'agency' | 'admin';

export interface SessionProfile {
  id: string;
  role: Role;
  full_name: string;
  phone: string | null;
  locale: 'en' | 'ar';
  status: 'active' | 'suspended';
}
export interface Session {
  userId: string;
  email: string;
  profile: SessionProfile;
}

/** Cached per request. Uses getUser(), which validates the JWT with Supabase (never trust getSession on the server). */
export const getSession = cache(async (): Promise<Session | null> => {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role, full_name, phone, locale, status')
    .eq('id', data.user.id)
    .maybeSingle();
  if (!profile) return null;
  return { userId: data.user.id, email: data.user.email ?? '', profile: profile as SessionProfile };
});

export async function requireSession(locale: Locale, next?: string): Promise<Session> {
  const session = await getSession();
  if (!session) redirect(href(locale, `/login${next ? `?next=${encodeURIComponent(next)}` : ''}`));
  return session;
}

/** Page-level role guard. Users of another role are sent to their own dashboard. */
export async function requireRole(locale: Locale, roles: Role[]): Promise<Session> {
  const session = await requireSession(locale);
  if (!roles.includes(session.profile.role)) redirect(href(locale, `/dashboard/${session.profile.role}`));
  return session;
}
