import type { Metadata } from 'next';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { PageHeader } from '@/components/common';
import { CaseRequestForm } from '@/components/forms/case-forms';
import { requireSession } from '@/lib/auth';
import { getRefData } from '@/lib/refdata';
import { pageLocale } from '@/lib/page';
import { getDictionary } from '@/lib/i18n/get-dictionary';
import { href } from '@/lib/i18n/config';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDictionary(locale === 'ar' ? 'ar' : 'en').request.title };
}

export default async function NewCasePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, dict } = await pageLocale(params);
  const session = await requireSession(locale, href(locale, '/cases/new'));
  const role = session.profile.role;
  const ref = await getRefData(locale);

  return (
    <div className="container max-w-4xl py-10">
      <PageHeader title={dict.request.title} subtitle={dict.request.subtitle} />
      {role === 'patient' || role === 'agency' ? (
        <CaseRequestForm governorates={ref.governorates} cities={ref.cities} specializations={ref.specializations} defaultPhone={session.profile.phone ?? ''} />
      ) : (
        <div className="space-y-4">
          <Alert tone="warning">{dict.errors.forbidden}</Alert>
          <Link href={href(locale, `/dashboard/${role}`)} className={buttonVariants({ variant: 'outline' })}>{dict.common.backToDashboard}</Link>
        </div>
      )}
    </div>
  );
}
