import type { MetadataRoute } from 'next';

const PAGES = ['', '/nurses', '/cases', '/how-it-works', '/about', '/contact', '/privacy', '/terms'];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  return PAGES.flatMap((p) =>
    (['en', 'ar'] as const).map((l) => ({
      url: `${base}/${l}${p}`,
      changeFrequency: 'weekly' as const,
      alternates: { languages: { en: `${base}/en${p}`, ar: `${base}/ar${p}` } },
    })),
  );
}
