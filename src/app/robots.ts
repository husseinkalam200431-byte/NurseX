import type { MetadataRoute } from 'next';

/**
 * The site stays hidden from search engines until the owner approves the launch:
 * set NEXT_PUBLIC_ALLOW_INDEXING=true in Vercel (Production) on launch day.
 */
export default function robots(): MetadataRoute.Robots {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  if (process.env.NEXT_PUBLIC_ALLOW_INDEXING !== 'true') return { rules: [{ userAgent: '*', disallow: '/' }] };
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/en/dashboard', '/ar/dashboard', '/auth/'] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
