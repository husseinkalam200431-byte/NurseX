'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  LayoutDashboard, UserCircle, Users, MessageSquare, Bell, Settings, PlusCircle, Briefcase, BadgeCheck, FileCheck2, ClipboardCheck,
  CalendarCheck, Flag, Mail, MapPin, Tags, SlidersHorizontal, ScrollText, Search, Building2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useDict } from '@/components/dictionary-provider';

const icons = {
  overview: LayoutDashboard, profile: UserCircle, users: Users, messages: MessageSquare, bell: Bell, settings: Settings, plus: PlusCircle,
  briefcase: Briefcase, verify: BadgeCheck, certificate: FileCheck2, cases: ClipboardCheck, bookings: CalendarCheck, reports: Flag,
  contact: Mail, locations: MapPin, categories: Tags, platform: SlidersHorizontal, audit: ScrollText, search: Search, agency: Building2,
};
export type DashIcon = keyof typeof icons;
export interface DashNavItem { href: string; label: string; icon: DashIcon; badge?: number; match?: 'exact' | 'prefix' | 'query'; tab?: string }

export function DashNav({ items }: { items: DashNavItem[] }) {
  const dict = useDict();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = params.get('tab');
  const active = (i: DashNavItem) => {
    const path = i.href.split('?')[0];
    if (i.match === 'query') return pathname === path && (tab ?? 'overview') === i.tab;
    if (i.match === 'prefix') return pathname.startsWith(path);
    return pathname === path;
  };
  return (
    <nav aria-label={dict.a11y.dashNav} className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
      {items.map((i) => {
        const Icon = icons[i.icon];
        const isActive = active(i);
        return (
          <Link key={i.href} href={i.href} aria-current={isActive ? 'page' : undefined}
            className={cn('flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-muted', isActive ? 'bg-brand-50 text-brand-700' : 'text-foreground/75')}>
            <Icon className="h-4 w-4" aria-hidden />
            <span className="whitespace-nowrap">{i.label}</span>
            {!!i.badge && i.badge > 0 && <span className="ms-auto rounded-full bg-destructive px-1.5 text-[10px] font-bold text-white">{i.badge}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
