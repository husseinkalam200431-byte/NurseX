import Link from 'next/link';
import { ArrowLeft, MessageSquare } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Avatar, EmptyState, PageHeader } from '@/components/common';
import { MessageForm } from '@/components/forms/small-forms';
import { requireSession } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { formatDateTime, cn } from '@/lib/utils';
import { first, pageLocale, type SearchParams } from '@/lib/page';
import { href } from '@/lib/i18n/config';

export default async function MessagesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, dict } = await pageLocale(params);
  const session = await requireSession(locale, href(locale, '/dashboard/messages'));
  const me = session.userId;
  const withParam = first((await searchParams).with);
  const activeId = /^[0-9a-f-]{36}$/i.test(withParam) && withParam !== me ? withParam : null;
  const t = dict.messages;
  const supabase = await createClient();

  const { data } = await supabase.from('messages').select('id, sender_id, recipient_id, body, read_at, created_at').or(`sender_id.eq.${me},recipient_id.eq.${me}`).order('created_at', { ascending: false }).limit(400);
  const msgs = (data ?? []) as any[];

  const byPeer = new Map<string, any[]>();
  msgs.forEach((m) => {
    const peer = m.sender_id === me ? m.recipient_id : m.sender_id;
    byPeer.set(peer, [...(byPeer.get(peer) ?? []), m]);
  });
  const peerIds = Array.from(new Set([...byPeer.keys(), ...(activeId ? [activeId] : [])]));
  const { data: contacts } = peerIds.length ? await supabase.from('contacts').select('id, display_name').in('id', peerIds) : { data: [] as any[] };
  const names = new Map<string, string>((contacts ?? []).map((c: any) => [c.id, c.display_name]));

  const threads = Array.from(byPeer.entries())
    .map(([peer, list]) => ({ peer, last: list[0], unread: list.filter((m) => m.recipient_id === me && !m.read_at).length }))
    .sort((a, b) => +new Date(b.last.created_at) - +new Date(a.last.created_at));

  // Open conversation: oldest → newest, and mark what the other person sent as read
  let thread: any[] = [];
  if (activeId) {
    thread = (byPeer.get(activeId) ?? []).slice().reverse();
    if (thread.some((m) => m.recipient_id === me && !m.read_at)) {
      await supabase.from('messages').update({ read_at: new Date().toISOString() }).eq('sender_id', activeId).eq('recipient_id', me).is('read_at', null);
    }
  }
  const activeName = activeId ? names.get(activeId) : undefined;

  return (
    <div>
      <PageHeader title={t.title} />
      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className={cn('space-y-2', activeId && 'hidden lg:block')}>
          {threads.length === 0 ? <EmptyState icon={<MessageSquare className="h-6 w-6" />} title={t.empty} text={t.newConversation} /> : threads.map((th) => (
            <Link key={th.peer} href={href(locale, `/dashboard/messages?with=${th.peer}`)} className="block">
              <Card className={cn('flex items-center gap-3 p-3 transition-colors hover:bg-muted/50', th.peer === activeId && 'ring-2 ring-primary/40')}>
                <Avatar name={names.get(th.peer) ?? '?'} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2"><p className="truncate font-medium">{names.get(th.peer) ?? dict.common.unknown}</p>{th.unread > 0 && <span className="rounded-full bg-destructive px-1.5 text-[10px] font-bold text-white">{th.unread}</span>}</div>
                  <p className={cn('truncate text-xs', th.unread ? 'font-semibold' : 'text-muted-foreground')}>{th.last.body}</p>
                </div>
              </Card>
            </Link>
          ))}
        </div>

        <div className={cn(!activeId && 'hidden lg:block')}>
          {!activeId ? (
            <Card className="flex h-80 items-center justify-center p-6 text-muted-foreground">{t.select}</Card>
          ) : !activeName ? (
            <div className="space-y-3"><Alert tone="warning">{dict.errors.forbidden}</Alert><Link href={href(locale, '/dashboard/messages')} className={buttonVariants({ variant: 'outline', size: 'sm' })}>{t.title}</Link></div>
          ) : (
            <Card className="flex min-h-[28rem] flex-col">
              <div className="flex items-center gap-3 border-b p-3">
                <Link href={href(locale, '/dashboard/messages')} className={buttonVariants({ variant: 'ghost', size: 'icon', className: 'lg:hidden' })} aria-label={dict.common.back}><ArrowLeft className="h-4 w-4 rtl:rotate-180" /></Link>
                <Avatar name={activeName} size={36} />
                <p className="font-semibold">{activeName}</p>
              </div>
              <div className="flex max-h-[28rem] flex-1 flex-col gap-2 overflow-y-auto p-4">
                {thread.length === 0 && <p className="m-auto text-sm text-muted-foreground">{t.newConversation}</p>}
                {thread.map((m) => {
                  const mine = m.sender_id === me;
                  return (
                    <div key={m.id} className={cn('max-w-[85%] rounded-2xl px-3.5 py-2 text-sm', mine ? 'self-end bg-primary text-primary-foreground' : 'self-start bg-muted')}>
                      <p className="whitespace-pre-line break-words">{m.body}</p>
                      <p className={cn('mt-1 text-[10px]', mine ? 'text-white/70' : 'text-muted-foreground')} dir="ltr">{formatDateTime(m.created_at, locale)}</p>
                    </div>
                  );
                })}
              </div>
              <div className="border-t p-3"><MessageForm recipientId={activeId} compact /></div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
