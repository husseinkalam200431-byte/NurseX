import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { Inter, Noto_Sans_Arabic } from 'next/font/google';
import '../globals.css';
import { DictionaryProvider } from '@/components/dictionary-provider';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';
import { getDictionary } from '@/lib/i18n/get-dictionary';
import { isLocale, localeMeta, locales } from '@/lib/i18n/config';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const arabic = Noto_Sans_Arabic({ subsets: ['arabic'], variable: '--font-arabic', display: 'swap' });

export const viewport: Viewport = { themeColor: '#1862d9', width: 'device-width', initialScale: 1 };

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const dict = getDictionary(locale);
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
    title: { default: `NurseX — ${dict.brand.tagline}`, template: '%s · NurseX' },
    description: dict.home.heroSubtitle,
    alternates: { languages: { en: '/en', ar: '/ar' } },
    openGraph: { title: 'NurseX', description: dict.home.heroSubtitle, type: 'website', locale: locale === 'ar' ? 'ar_LB' : 'en_US' },
  };
}

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);

  return (
    <html lang={locale} dir={localeMeta[locale].dir} className={`${inter.variable} ${arabic.variable}`}>
      <body className="flex min-h-screen flex-col">
        <DictionaryProvider dict={dict} locale={locale}>
          <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2">
            {dict.a11y.skip}
          </a>
          <SiteHeader locale={locale} />
          <main id="main" className="flex-1">{children}</main>
          <SiteFooter locale={locale} dict={dict} />
        </DictionaryProvider>
      </body>
    </html>
  );
}
