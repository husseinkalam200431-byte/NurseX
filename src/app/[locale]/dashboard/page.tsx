import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { pageLocale } from '@/lib/page';
import { href } from '@/lib/i18n/config';

/** /dashboard sends each user to the dashboard for their role. */
export default async function DashboardIndex({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await pageLocale(params);
  const session = await requireSession(locale, href(locale, '/dashboard'));
  redirect(href(locale, `/dashboard/${session.profile.role}`));
}
