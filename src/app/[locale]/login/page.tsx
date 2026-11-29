import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell } from '@/components/auth-shell';
import { LoginForm } from '@/components/forms/auth-forms';
import { first, pageLocale, type SearchParams } from '@/lib/page';
import { href } from '@/lib/i18n/config';
import { getDictionary } from '@/lib/i18n/get-dictionary';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDictionary(locale === 'ar' ? 'ar' : 'en').nav.login };
}

export default async function LoginPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, dict } = await pageLocale(params);
  const sp = await searchParams;
  return (
    <AuthShell
      title={dict.auth.loginTitle}
      subtitle={dict.auth.loginSubtitle}
      footer={<>{dict.auth.noAccount} <Link className="font-medium text-primary hover:underline" href={href(locale, '/register')}>{dict.nav.register}</Link></>}
    >
      <LoginForm next={first(sp.next)} linkError={first(sp.error) === 'link'} />
    </AuthShell>
  );
}
