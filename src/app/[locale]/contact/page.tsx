import type { Metadata } from 'next';
import { Mail, MapPin, Siren } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { PageHeader } from '@/components/common';
import { ContactForm } from '@/components/forms/contact-form';
import { pageLocale } from '@/lib/page';
import { getDictionary } from '@/lib/i18n/get-dictionary';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDictionary(locale === 'ar' ? 'ar' : 'en').contact.title };
}

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { dict } = await pageLocale(params);
  const t = dict.contact;
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <div className="container max-w-5xl py-12">
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="p-6"><ContactForm /></Card>
        <div className="space-y-4">
          <Card className="space-y-4 p-6">
            <h2 className="font-semibold">{t.infoTitle}</h2>
            <p className="text-sm text-muted-foreground">{t.infoText}</p>
            {email && <p className="flex items-center gap-2 text-sm"><Mail className="h-4 w-4 text-brand-600" /><span className="ltr-isolate">{email}</span></p>}
            <p className="flex items-center gap-2 text-sm"><MapPin className="h-4 w-4 text-brand-600" />{t.location}</p>
          </Card>
          <Alert tone="warning"><span className="flex gap-2"><Siren className="mt-0.5 h-4 w-4 shrink-0" />{t.emergency}</span></Alert>
        </div>
      </div>
    </div>
  );
}
