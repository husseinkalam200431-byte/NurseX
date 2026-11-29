import Link from 'next/link';
import { Logo } from '@/components/logo';
import { href, type Locale } from '@/lib/i18n/config';
import { fmt, type Dictionary } from '@/lib/i18n/get-dictionary';

export function SiteFooter({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const col = (title: string, items: { path: string; label: string }[]) => (
    <div>
      <h4 className="mb-3 text-sm font-semibold">{title}</h4>
      <ul className="space-y-2 text-sm text-muted-foreground">
        {items.map((i) => (
          <li key={i.path}><Link href={href(locale, i.path)} className="hover:text-primary">{i.label}</Link></li>
        ))}
      </ul>
    </div>
  );
  return (
    <footer className="mt-auto border-t bg-white">
      <div className="container grid gap-10 py-12 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <Logo href={href(locale, '/')} />
          <p className="mt-4 max-w-xs text-sm text-muted-foreground">{dict.footer.blurb}</p>
        </div>
        {col(dict.footer.platform, [
          { path: '/nurses', label: dict.nav.findNurse }, { path: '/cases', label: dict.nav.cases },
          { path: '/how-it-works', label: dict.nav.howItWorks }, { path: '/register', label: dict.nav.register },
        ])}
        {col(dict.footer.company, [{ path: '/about', label: dict.nav.about }, { path: '/contact', label: dict.nav.contact }])}
        {col(dict.footer.legal, [{ path: '/privacy', label: dict.auth.privacy }, { path: '/terms', label: dict.auth.terms }])}
      </div>
      <div className="border-t">
        <div className="container flex flex-col gap-2 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>{fmt(dict.footer.rights, { year: new Date().getFullYear() })}</span>
          <span>{dict.footer.disclaimer}</span>
        </div>
      </div>
    </footer>
  );
}
