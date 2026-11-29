import Link from 'next/link';
import { cookies } from 'next/headers';
import { buttonVariants } from '@/components/ui/button';
import { getDictionary } from '@/lib/i18n/get-dictionary';
import { href, isLocale } from '@/lib/i18n/config';

export default async function NotFound() {
  const c = (await cookies()).get('NEXT_LOCALE')?.value;
  const locale = isLocale(c) ? c : 'en';
  const dict = getDictionary(locale);
  return (
    <div className="container flex min-h-[50vh] flex-col items-center justify-center py-20 text-center">
      <p className="text-6xl font-bold text-brand-600" dir="ltr">404</p>
      <h1 className="mt-4 text-2xl font-bold">{dict.errors.pageNotFoundTitle}</h1>
      <p className="mt-2 text-muted-foreground">{dict.errors.pageNotFoundText}</p>
      <Link href={href(locale, '/')} className={buttonVariants({ className: 'mt-6' })}>{dict.nav.home}</Link>
    </div>
  );
}
