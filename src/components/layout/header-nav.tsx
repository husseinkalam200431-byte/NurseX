'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, Globe, LogOut, Menu, X, LayoutDashboard } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Logo } from '@/components/logo';
import { useDict, useLocale } from '@/components/dictionary-provider';
import { href, locales, localeMeta, type Locale } from '@/lib/i18n/config';
import { cn } from '@/lib/utils';

export interface HeaderUser { name: string; role: 'patient' | 'nurse' | 'agency' | 'admin' }

export function HeaderNav({ user, unread, logout }: { user: HeaderUser | null; unread: number; logout: () => Promise<void> }) {
  const dict = useDict();
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const links = [
    { path: '/', label: dict.nav.home },
    { path: '/nurses', label: dict.nav.findNurse },
    { path: '/cases', label: dict.nav.cases },
    { path: '/how-it-works', label: dict.nav.howItWorks },
    { path: '/about', label: dict.nav.about },
    { path: '/contact', label: dict.nav.contact },
  ];

  function switchLocale(next: Locale) {
    const parts = window.location.pathname.split('/');
    parts[1] = next;
    router.push(parts.join('/') + window.location.search);
    router.refresh();
  }
  const other = locales.find((l) => l !== locale)!;
  const isActive = (p: string) => (p === '/' ? pathname === href(locale, '/') : pathname.startsWith(href(locale, p)));

  const langButton = (
    <button type="button" onClick={() => switchLocale(other)} className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'gap-1.5')} aria-label={`${dict.nav.language}: ${localeMeta[other].name}`}>
      <Globe className="h-4 w-4" aria-hidden />
      {localeMeta[other].name}
    </button>
  );

  return (
    <header className="sticky top-0 z-40 border-b bg-white/85 backdrop-blur supports-[backdrop-filter]:bg-white/70">
      <div className="container flex h-16 items-center justify-between gap-4">
        <Logo href={href(locale, '/')} />

        <nav className="hidden items-center gap-1 lg:flex" aria-label={dict.a11y.mainNav}>
          {links.map((l) => (
            <Link key={l.path} href={href(locale, l.path)}
              className={cn('rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-muted', isActive(l.path) ? 'bg-brand-50 text-brand-700' : 'text-foreground/80')}>
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          {langButton}
          {user ? (
            <>
              <Link href={href(locale, '/dashboard/notifications')} className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'relative')} aria-label={dict.nav.notifications}>
                <Bell className="h-5 w-5" aria-hidden />
                {unread > 0 && <span className="absolute end-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
              </Link>
              <Link href={href(locale, '/dashboard')} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
                <LayoutDashboard className="h-4 w-4" aria-hidden /> {dict.nav.dashboard}
              </Link>
              <form action={logout}>
                <Button type="submit" variant="ghost" size="sm" aria-label={dict.nav.logout}><LogOut className="h-4 w-4 rtl:rotate-180" aria-hidden /> {dict.nav.logout}</Button>
              </form>
            </>
          ) : (
            <>
              <Link href={href(locale, '/login')} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>{dict.nav.login}</Link>
              <Link href={href(locale, '/register')} className={buttonVariants({ size: 'sm' })}>{dict.nav.register}</Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 lg:hidden">
          {user && (
            <Link href={href(locale, '/dashboard/notifications')} className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'relative')} aria-label={dict.nav.notifications}>
              <Bell className="h-5 w-5" aria-hidden />
              {unread > 0 && <span className="absolute end-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
            </Link>
          )}
          <Button variant="ghost" size="icon" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={dict.nav.menu}>
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {open && (
        <div className="border-t bg-white lg:hidden">
          <nav className="container flex flex-col gap-1 py-3" aria-label={dict.a11y.mobileNav}>
            {links.map((l) => (
              <Link key={l.path} href={href(locale, l.path)} className={cn('rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-muted', isActive(l.path) && 'bg-brand-50 text-brand-700')}>{l.label}</Link>
            ))}
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t pt-3">
              {langButton}
              {user ? (
                <>
                  <Link href={href(locale, '/dashboard')} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>{dict.nav.dashboard}</Link>
                  <form action={logout}><Button type="submit" variant="outline" size="sm">{dict.nav.logout}</Button></form>
                </>
              ) : (
                <>
                  <Link href={href(locale, '/login')} className={buttonVariants({ variant: 'outline', size: 'sm' })}>{dict.nav.login}</Link>
                  <Link href={href(locale, '/register')} className={buttonVariants({ size: 'sm' })}>{dict.nav.register}</Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
