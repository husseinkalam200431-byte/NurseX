import { createBrowserClient } from '@supabase/ssr';

/** Browser client (anon key only, RLS-protected). Used for realtime-free reads in client components. */
export function createClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}
