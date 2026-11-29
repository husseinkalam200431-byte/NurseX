import type { Metadata } from 'next';
import { Eye, Scale, ShieldCheck } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { PageHeader } from '@/components/common';
import { pageLocale } from '@/lib/page';
import { getDictionary } from '@/lib/i18n/get-dictionary';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDictionary(locale === 'ar' ? 'ar' : 'en').about.title };
}

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { dict } = await pageLocale(params);
  const t = dict.about;
  const icons = [ShieldCheck, Eye, Scale];
  return (
    <div className="container max-w-4xl py-12">
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <p className="text-lg leading-relaxed">{t.story}</p>
      <Card className="my-8 bg-gradient-to-br from-brand-50 to-teal-50 p-6">
        <h2 className="text-xl font-bold">{t.missionTitle}</h2>
        <p className="mt-2 text-muted-foreground">{t.mission}</p>
      </Card>
      <h2 className="mb-4 text-xl font-bold">{t.valuesTitle}</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        {t.values.map((v, i) => {
          const Icon = icons[i];
          return (
            <Card key={v.title} className="p-5">
              <Icon className="mb-3 h-6 w-6 text-teal-600" aria-hidden />
              <h3 className="font-semibold">{v.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{v.text}</p>
            </Card>
          );
        })}
      </div>
      <Alert tone="warning" className="mt-8"><strong>{t.notTitle}.</strong> {t.notText}</Alert>
    </div>
  );
}
