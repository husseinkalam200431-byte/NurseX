import { fmt, type Dictionary } from '@/lib/i18n/get-dictionary';
import { formatDate } from '@/lib/utils';
import { href, type Locale } from '@/lib/i18n/config';

export interface NotificationRow {
  id: string; type: string; data: Record<string, unknown> | null; read_at: string | null; created_at: string;
}

export function notificationText(dict: Dictionary, locale: Locale, n: NotificationRow): string {
  const types = dict.notifications.types as Record<string, string>;
  const template = types[n.type] ?? types.default;
  const d = (n.data ?? {}) as Record<string, string | number | null>;
  return fmt(template, {
    ...d,
    start_date: typeof d.start_date === 'string' ? formatDate(d.start_date, locale) : '',
    end_date: typeof d.end_date === 'string' ? formatDate(d.end_date, locale) : '',
    note: typeof d.note === 'string' ? d.note : '',
    nurse_name: d.nurse_name ?? '', case_title: d.case_title ?? '', sender_name: d.sender_name ?? '', title: d.title ?? '', rating: d.rating ?? '',
  }).trim();
}

export function notificationLink(locale: Locale, n: NotificationRow): string {
  const d = (n.data ?? {}) as Record<string, string>;
  if (n.type === 'new_message' && d.sender_id) return href(locale, `/dashboard/messages?with=${d.sender_id}`);
  if ((n.type === 'application_received' || n.type === 'case_approved' || n.type === 'case_rejected') && d.case_id) return href(locale, `/dashboard/cases/${d.case_id}`);
  if (n.type.startsWith('certificate_') || n.type.startsWith('profile_')) return href(locale, '/dashboard');
  return href(locale, '/dashboard');
}
