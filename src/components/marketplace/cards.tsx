import Link from 'next/link';
import { Clock, MapPin, Sparkles, Wallet, CalendarDays, Moon, Sun } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, Stars, VerifiedBadge, isFeatured } from '@/components/common';
import { formatDate, formatUsd, cn } from '@/lib/utils';
import { fmt, type Dictionary } from '@/lib/i18n/get-dictionary';
import { href, type Locale } from '@/lib/i18n/config';

export interface NurseCardData {
  id: string; display_name: string; headline: string | null; avatar_url: string | null; rating_avg: number; rating_count: number;
  years_experience: number; hourly_rate_usd: number | null; shift_rate_usd: number | null; daily_rate_usd: number | null; featured_until?: string | null;
  place: string; specs: string[]; agencyName?: string | null; reasons?: string[]; score?: number; category?: string | null;
}

export function NurseCard({ n, dict, locale, query = '' }: { n: NurseCardData; dict: Dictionary; locale: Locale; query?: string }) {
  const price = n.daily_rate_usd != null ? [formatUsd(n.daily_rate_usd), dict.nurses.perDay] : n.shift_rate_usd != null ? [formatUsd(n.shift_rate_usd), dict.nurses.perShift] : n.hourly_rate_usd != null ? [formatUsd(n.hourly_rate_usd), dict.nurses.perHour] : null;
  const featured = isFeatured(n.featured_until);
  return (
    <Link href={`${href(locale, `/nurses/${n.id}`)}${query}`} className="group block h-full">
      <Card className={cn('flex h-full flex-col p-5 transition-all group-hover:-translate-y-0.5 group-hover:shadow-lift', featured && 'ring-2 ring-amber-300/70')}>
        <div className="flex items-start gap-4">
          <Avatar name={n.display_name} src={n.avatar_url} size={56} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="truncate font-semibold group-hover:text-primary">{n.display_name}</h3>
              <VerifiedBadge label={dict.common.verified} />
            </div>
            {n.category && <p className="mt-0.5 text-xs font-semibold text-primary">{n.category}</p>}
            {n.headline && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{n.headline}</p>}
          </div>
          {featured && <Badge tone="amber"><Sparkles className="h-3 w-3" />{dict.cases.featured}</Badge>}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          <Stars rating={n.rating_avg} count={n.rating_count || undefined} noRatingLabel={dict.nurses.noRating} />
          <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{fmt(dict.common.years, { n: n.years_experience })}</span>
          {n.place && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{n.place}</span>}
        </div>
        {n.specs.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">{n.specs.slice(0, 3).map((s) => <Badge key={s} tone="teal">{s}</Badge>)}{n.specs.length > 3 && <Badge>+{n.specs.length - 3}</Badge>}</div>
        )}
        {n.reasons && n.reasons.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {n.reasons.map((r) => <Badge key={r} tone="blue">{(dict.enums.matchReason as Record<string, string>)[r] ?? r}</Badge>)}
          </div>
        )}
        <div className="mt-auto flex items-end justify-between pt-4">
          <div>
            {n.agencyName && <p className="mb-1 text-xs text-muted-foreground">{dict.nurseProfile.agencyManaged.replace('{agency}', n.agencyName)}</p>}
            {price && <p className="text-lg font-bold" dir="ltr">{price[0]} <span className="text-xs font-normal text-muted-foreground">{price[1]}</span></p>}
          </div>
          {n.score !== undefined && <Badge tone="blue">{dict.dash.patient.matchScore} {n.score}%</Badge>}
        </div>
      </Card>
    </Link>
  );
}

export interface CaseCardData {
  id: string; title: string; care_summary: string; specialization?: string; place: string; start_date: string; duration_days: number;
  shift: string; budget_min_usd: number | null; budget_max_usd: number | null; price_unit: string; created_at: string; featured_until?: string | null;
  owner_role?: string; agency_name?: string | null; agency_verified?: boolean | null; reasons?: string[];
}

export function budgetLabel(c: Pick<CaseCardData, 'budget_min_usd' | 'budget_max_usd' | 'price_unit'>, dict: Dictionary): string {
  const unit = (dict.enums.priceUnit as Record<string, string>)[c.price_unit] ?? '';
  const min = c.budget_min_usd, max = c.budget_max_usd;
  if (min != null && max != null) return min === max ? `${formatUsd(max)} ${unit}` : `${formatUsd(min)} – ${formatUsd(max)} ${unit}`;
  if (max != null) return `${fmt(dict.cases.upTo, { amount: formatUsd(max) })} ${unit}`;
  if (min != null) return `${fmt(dict.cases.fromAmount, { amount: formatUsd(min) })} ${unit}`;
  return dict.cases.flexibleBudget;
}

export function CaseCard({ c, dict, locale, hrefOverride }: { c: CaseCardData; dict: Dictionary; locale: Locale; hrefOverride?: string }) {
  const featured = isFeatured(c.featured_until);
  const ShiftIcon = c.shift === 'night' ? Moon : Sun;
  return (
    <Link href={hrefOverride ?? href(locale, `/cases/${c.id}`)} className="group block h-full">
      <Card className={cn('flex h-full flex-col p-5 transition-all group-hover:-translate-y-0.5 group-hover:shadow-lift', featured && 'ring-2 ring-amber-300/70')}>
        <div className="flex flex-wrap items-center gap-2">
          {featured && <Badge tone="amber"><Sparkles className="h-3 w-3" />{dict.cases.featured}</Badge>}
          {c.specialization && <Badge tone="teal">{c.specialization}</Badge>}
          {c.owner_role === 'agency' && <Badge tone="blue">{c.agency_name ?? dict.roles.agency}{c.agency_verified ? ' ✓' : ''}</Badge>}
        </div>
        <h3 className="mt-3 font-semibold leading-snug group-hover:text-primary">{c.title}</h3>
        <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{c.care_summary}</p>
        <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{c.place}</span></div>
          <div className="flex items-center gap-1.5"><ShiftIcon className="h-3.5 w-3.5 shrink-0" />{(dict.enums.shift as Record<string, string>)[c.shift]}</div>
          <div className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 shrink-0" />{formatDate(c.start_date, locale)}</div>
          <div className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 shrink-0" />{c.duration_days === 1 ? dict.common.day : fmt(dict.common.days, { n: c.duration_days })}</div>
        </dl>
        <div className="mt-auto flex items-center justify-between border-t pt-3 text-sm">
          <span className="flex items-center gap-1.5 font-semibold" dir="ltr"><Wallet className="h-4 w-4 text-teal-600" />{budgetLabel(c, dict)}</span>
          <span className="text-xs text-muted-foreground">{formatDate(c.created_at, locale)}</span>
        </div>
      </Card>
    </Link>
  );
}
