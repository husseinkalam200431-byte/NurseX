import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { isLocale, pickLocaleFromHeader } from '@/lib/i18n/config';

const PROTECTED = ['/dashboard', '/cases/new', '/reset-password'];

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const segments = pathname.split('/');
  const first = segments[1];

  // 1. Locale routing: /nurses → /en/nurses (or /ar/nurses)
  if (!isLocale(first)) {
    const cookieLocale = request.cookies.get('NEXT_LOCALE')?.value;
    const locale = isLocale(cookieLocale) ? cookieLocale : pickLocaleFromHeader(request.headers.get('accept-language'));
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}${pathname === '/' ? '' : pathname}`;
    return NextResponse.redirect(url);
  }
  const locale = first;
  const rest = '/' + segments.slice(2).join('/');
  const setLocaleCookie = (res: NextResponse) =>
    res.cookies.set('NEXT_LOCALE', locale, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });

  let response = NextResponse.next({ request });
  setLocaleCookie(response);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    // Not configured yet: only database-free pages are available; everything else shows setup instructions.
    const staticPages = ['/', '/about', '/how-it-works', '/contact', '/privacy', '/terms', '/setup'];
    if (!staticPages.includes(rest.replace(/\/$/, '') || '/')) {
      const target = request.nextUrl.clone();
      target.pathname = `/${locale}/setup`;
      target.search = '';
      return NextResponse.redirect(target);
    }
    return response;
  }

  // 2. Refresh the Supabase session cookie and read the user (validated server-side)
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list: { name: string; value: string; options: CookieOptions }[]) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        setLocaleCookie(response);
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const redirectWithCookies = (target: URL) => {
    const res = NextResponse.redirect(target);
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  // 3. Route protection (role checks happen in the dashboard layouts, backed by RLS)
  if (!user && PROTECTED.some((p) => rest === p || rest.startsWith(p + '/'))) {
    const target = request.nextUrl.clone();
    target.pathname = `/${locale}/login`;
    target.search = `?next=${encodeURIComponent(pathname + search)}`;
    return redirectWithCookies(target);
  }
  if (user && (rest === '/login' || rest === '/register')) {
    const target = request.nextUrl.clone();
    target.pathname = `/${locale}/dashboard`;
    target.search = '';
    return redirectWithCookies(target);
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|auth/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)'],
};
