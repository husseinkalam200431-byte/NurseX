import Link from 'next/link';
import { Bell, Check } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { ActionButton } from '@/components/action-controls';
import { EmptyState, PageHeader } from '@/components/common';
import { requireSession } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { notificationLink, notificationText, type NotificationRow } from '@/lib/notifications';
import { markNotificationReadAction, markNotificationsReadAction } from '@/actions/shared';
import { formatDateTime, cn } from '@/lib/utils';
import { href } from '@/lib/i18n/config';
import { pageLocale } from '@/lib/page';

export default async function NotificationsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, dict } = await pageLocale(params);
  await requireSession(locale, href(locale, '/dashboard/notifications'));
  const supabase = await createClient();
  const { data } = await supabase.from('notifications').select('id, type, data, read_at, created_at').order('created_at', { ascending: false }).limit(100);
  const rows = (data ?? []) as NotificationRow[];
  const unread = rows.filter((r) => !r.read_at).length;

  return (
    <div>
      <PageHeader title={dict.notifications.title} actions={unread > 0 ? <ActionButton action={markNotificationsReadAction} variant="outline" size="sm"><Check className="h-4 w-4" />{dict.notifications.markAll}</ActionButton> : undefined} />
      {rows.length === 0 ? <EmptyState icon={<Bell className="h-6 w-6" />} title={dict.notifications.empty} /> : (
        <div className="space-y-2">
          {rows.map((n) => (
            <Card key={n.id} className={cn('flex items-center justify-between gap-3 p-3 sm:p-4', !n.read_at && 'border-brand-200 bg-brand-50/50')}>
              <Link href={notificationLink(locale, n)} className="min-w-0 flex-1">
                <p className={cn('text-sm', !n.read_at && 'font-semibold')}>{notificationText(dict, locale, n)}</p>
                <p className="mt-0.5 text-xs text-muted-foreground" dir="ltr">{formatDateTime(n.created_at, locale)}</p>
              </Link>
              {!n.read_at && <ActionButton action={markNotificationReadAction.bind(null, n.id)} size="sm" variant="ghost">{dict.common.mark}</ActionButton>}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
