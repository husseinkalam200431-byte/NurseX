import { getSession } from '@/lib/auth';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { logoutAction } from '@/actions/auth';
import type { Locale } from '@/lib/i18n/config';
import { HeaderNav } from './header-nav';

export async function SiteHeader({ locale }: { locale: Locale }) {
  const session = await getSession();
  let unread = 0;
  if (session && isSupabaseConfigured()) {
    const supabase = await createClient();
    const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
    unread = count ?? 0;
  }
  return (
    <HeaderNav
      user={session ? { name: session.profile.full_name, role: session.profile.role } : null}
      unread={unread}
      logout={logoutAction.bind(null, locale)}
    />
  );
}
