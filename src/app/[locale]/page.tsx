import Link from 'next/link';
import {
  ArrowRight, BadgeCheck, CalendarCheck, ClipboardList, Lock, Search, Sparkles, Star, UserSearch, Users, Building2, HeartPulse, Languages, MapPin, ShieldCheck, Stethoscope,
} from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { pageLocale } from '@/lib/page';
import { href } from '@/lib/i18n/config';
import { cn } from '@/lib/utils';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, dict } = await pageLocale(params);
  const t = dict.home;
  const featureIcons = [ClipboardList, UserSearch, Sparkles, BadgeCheck, Lock, CalendarCheck];
  const trustIcons = [BadgeCheck, Lock, Languages, MapPin];
  const audienceIcons = [HeartPulse, Stethoscope, Building2];
  const audienceLinks = ['/register', '/register', '/register'];

  return (
    <>
      {/* HERO */}
      <section className="hero-bg relative overflow-hidden">
        <div className="grid-dots pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" aria-hidden />
        <div className="container relative grid items-center gap-12 py-16 sm:py-24 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white/80 px-3 py-1 text-xs font-semibold text-teal-700 shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-500" /> {t.heroBadge}
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.15] sm:text-5xl lg:text-[3.4rem]">{t.heroTitle}</h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">{t.heroSubtitle}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={href(locale, '/nurses')} className={buttonVariants({ size: 'lg' })}>
                <Search className="h-5 w-5" /> {t.ctaFind}
              </Link>
              <Link href={href(locale, '/cases/new')} className={buttonVariants({ size: 'lg', variant: 'outline' })}>{t.ctaPost}</Link>
              <Link href={href(locale, '/register')} className={buttonVariants({ size: 'lg', variant: 'ghost' })}>
                {t.ctaJoin} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted-foreground">
              {t.trust.map((label, i) => {
                const Icon = trustIcons[i];
                return <li key={label} className="flex items-center gap-2"><Icon className="h-4 w-4 text-teal-600" aria-hidden />{label}</li>;
              })}
            </ul>
          </div>

          {/* decorative profile preview (illustrative, not real data) */}
          <div className="relative mx-auto w-full max-w-md animate-fade-up [animation-delay:150ms]" aria-hidden>
            <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-brand-200/60 to-teal-200/60 blur-2xl" />
            <Card className="relative p-5 shadow-lift">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-teal-500 text-lg font-bold text-white">NX</div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 font-semibold">{locale === 'ar' ? 'ممرضة معتمدة' : 'Registered nurse'} <ShieldCheck className="h-4 w-4 text-teal-600" /></div>
                  <div className="text-xs text-muted-foreground">{locale === 'ar' ? 'رعاية المسنين · ما بعد العمليات' : 'Elderly care · Post-surgical'}</div>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                {[['4.9', locale === 'ar' ? 'التقييم' : 'Rating'], ['9', locale === 'ar' ? 'سنوات' : 'Years'], ['$70', locale === 'ar' ? 'لليوم' : 'Per day']].map(([v, l]) => (
                  <div key={l} className="rounded-xl bg-muted/70 py-2"><div className="text-base font-bold" dir="ltr">{v}</div><div className="text-muted-foreground">{l}</div></div>
                ))}
              </div>
              <div className="mt-4 flex items-center gap-1 text-amber-400">{[0, 1, 2, 3, 4].map((i) => <Star key={i} className="h-4 w-4 fill-current" />)}</div>
            </Card>
            <Card className="absolute -bottom-6 -start-4 hidden w-56 animate-float p-3 shadow-lift sm:block">
              <div className="flex items-center gap-2 text-xs"><CalendarCheck className="h-4 w-4 text-brand-600" /><span className="font-semibold">{locale === 'ar' ? 'تم قبول الحجز' : 'Booking accepted'}</span></div>
            </Card>
          </div>
        </div>
      </section>

      {/* STATS */}
      <section className="border-y bg-white">
        <div className="container grid grid-cols-2 gap-6 py-8 md:grid-cols-4">
          {t.stats.map((s) => (
            <div key={s.label} className="text-center">
              <div className="text-3xl font-extrabold text-brand-700">{s.value}</div>
              <div className="mt-1 text-sm text-muted-foreground">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* FEATURES */}
      <section className="section">
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold">{t.featuresTitle}</h2>
            <p className="mt-3 text-muted-foreground">{t.featuresSubtitle}</p>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {t.features.map((f, i) => {
              const Icon = featureIcons[i];
              return (
                <Card key={f.title} className="p-6 transition-all hover:-translate-y-1 hover:shadow-lift">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Icon className="h-5 w-5" /></div>
                  <h3 className="font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{f.text}</p>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* STEPS */}
      <section className="section bg-white">
        <div className="container">
          <h2 className="text-center text-3xl font-bold">{t.stepsTitle}</h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            {t.steps.map((s, i) => (
              <li key={s.title} className="relative rounded-2xl border bg-background p-6">
                <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-teal-500 font-bold text-white" dir="ltr">{i + 1}</span>
                <h3 className="font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-8 text-center">
            <Link href={href(locale, '/how-it-works')} className={buttonVariants({ variant: 'outline' })}>{dict.common.learnMore}</Link>
          </div>
        </div>
      </section>

      {/* AUDIENCE */}
      <section className="section">
        <div className="container">
          <h2 className="text-center text-3xl font-bold">{t.audienceTitle}</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {t.audience.map((a, i) => {
              const Icon = audienceIcons[i];
              return (
                <Card key={a.title} className="flex flex-col p-6">
                  <div className={cn('mb-4 flex h-12 w-12 items-center justify-center rounded-xl', i === 1 ? 'bg-teal-50 text-teal-600' : 'bg-brand-50 text-brand-600')}><Icon className="h-6 w-6" /></div>
                  <h3 className="text-lg font-semibold">{a.title}</h3>
                  <p className="mt-2 flex-1 text-sm text-muted-foreground">{a.text}</p>
                  <Link href={`${href(locale, audienceLinks[i])}?role=${['patient', 'nurse', 'agency'][i]}`} className={buttonVariants({ variant: 'secondary', className: 'mt-5 w-full' })}>
                    {a.cta} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                  </Link>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="container pb-16">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-600 to-teal-600 px-6 py-14 text-center text-white sm:px-12">
          <Users className="absolute -end-6 -top-6 h-40 w-40 opacity-10" aria-hidden />
          <h2 className="text-3xl font-bold">{t.ctaTitle}</h2>
          <p className="mx-auto mt-3 max-w-xl text-white/85">{t.ctaText}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href={href(locale, '/register')} className={buttonVariants({ size: 'lg', className: 'bg-white text-brand-700 hover:bg-white/90' })}>{dict.common.getStarted}</Link>
            <Link href={href(locale, '/nurses')} className={buttonVariants({ size: 'lg', variant: 'ghost', className: 'text-white hover:bg-white/15' })}>{t.ctaFind}</Link>
          </div>
        </div>
        <p className="mt-6 text-center text-xs text-muted-foreground">{t.disclaimer}</p>
      </section>
    </>
  );
}
