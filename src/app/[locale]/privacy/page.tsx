import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal-page';
import { pageLocale } from '@/lib/page';
import { getDictionary } from '@/lib/i18n/get-dictionary';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDictionary(locale === 'ar' ? 'ar' : 'en').legal.privacy.title };
}

export default async function PrivacyPage({ params }: { params: Promise<{ locale: string }> }) {
  const { dict } = await pageLocale(params);
  return <LegalPage dict={dict} kind="privacy" />;
}
