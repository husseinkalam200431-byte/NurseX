import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell } from '@/components/auth-shell';
import { RegisterForm } from '@/components/forms/auth-forms';
import { first, pageLocale, type SearchParams } from '@/lib/page';
import { href } from '@/lib/i18n/config';
import { getDictionary } from '@/lib/i18n/get-dictionary';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDictionary(locale === 'ar' ? 'ar' : 'en').nav.register };
}

export default async function RegisterPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, dict } = await pageLocale(params);
  const role = first((await searchParams).role);
  const defaultRole = role === 'nurse' || role === 'agency' ? role : 'patient';
  return (
    <AuthShell
      wide
      title={dict.auth.registerTitle}
      subtitle={dict.auth.registerSubtitle}
      footer={<>{dict.auth.haveAccount} <Link className="font-medium text-primary hover:underline" href={href(locale, '/login')}>{dict.nav.login}</Link></>}
    >
      <RegisterForm defaultRole={defaultRole} />
    </AuthShell>
  );
}
