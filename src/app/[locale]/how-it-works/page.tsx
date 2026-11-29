import type { Metadata } from 'next';
import Link from 'next/link';
import { Building2, HeartPulse, Stethoscope } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';
import { PageHeader } from '@/components/common';
import { pageLocale } from '@/lib/page';
import { href } from '@/lib/i18n/config';
import { getDictionary } from '@/lib/i18n/get-dictionary';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDictionary(locale === 'ar' ? 'ar' : 'en').how.title };
}

export default async function HowItWorksPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, dict } = await pageLocale(params);
  const t = dict.how;
  const groups = [
    { title: t.patientsTitle, steps: t.patients, icon: HeartPulse, role: 'patient' },
    { title: t.nursesTitle, steps: t.nurses, icon: Stethoscope, role: 'nurse' },
    { title: t.agenciesTitle, steps: t.agencies, icon: Building2, role: 'agency' },
  ];
  return (
    <div className="container max-w-5xl py-12">
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <div className="grid gap-5 md:grid-cols-3">
        {groups.map((g) => (
          <Card key={g.title} className="flex flex-col p-6">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><g.icon className="h-5 w-5" /></span>
              <h2 className="font-semibold">{g.title}</h2>
            </div>
            <ol className="flex-1 space-y-3">
              {g.steps.map((s, i) => (
                <li key={s} className="flex gap-3 text-sm">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-teal-700" dir="ltr">{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
            <Link href={`${href(locale, '/register')}?role=${g.role}`} className={buttonVariants({ variant: 'secondary', className: 'mt-5' })}>{dict.common.getStarted}</Link>
          </Card>
        ))}
      </div>

      <h2 className="mb-4 mt-14 text-2xl font-bold">{t.faqTitle}</h2>
      <div className="space-y-3">
        {t.faq.map((f) => (
          <details key={f.q} className="group rounded-xl border bg-card p-4 open:shadow-soft">
            <summary className="cursor-pointer list-none font-medium marker:content-none">
              <span className="flex items-center justify-between gap-3">{f.q}<span className="text-brand-600 transition-transform group-open:rotate-45" aria-hidden>+</span></span>
            </summary>
            <p className="mt-3 text-sm text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
