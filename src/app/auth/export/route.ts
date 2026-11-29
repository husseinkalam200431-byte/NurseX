import { NextResponse, type NextRequest } from 'next/server';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

/** Personal data export (GDPR-style "download my data"). Signed-in users only; returns exactly their own data via a database function. */
export async function GET(request: NextRequest) {
  const site = request.headers.get('sec-fetch-site');
  if (site && !['same-origin', 'none'].includes(site)) return new NextResponse('Forbidden', { status: 403 });
  if (!isSupabaseConfigured()) return new NextResponse('Not configured', { status: 503 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } });

  const { data, error } = await supabase.rpc('export_my_data');
  if (error || !data) return new NextResponse('Export failed', { status: 500, headers: { 'Cache-Control': 'no-store' } });

  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="nursex-my-data-${day}.json"`,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
}
