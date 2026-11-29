import Image from 'next/image';
import { Star, ShieldCheck } from 'lucide-react';
import { cn, initials } from '@/lib/utils';
import { Card } from '@/components/ui/card';

export function PageHeader({ title, subtitle, actions, className }: { title: string; subtitle?: string; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, icon, tone = 'blue' }: { label: string; value: React.ReactNode; icon?: React.ReactNode; tone?: 'blue' | 'teal' | 'amber' | 'green' }) {
  const tones = { blue: 'bg-brand-50 text-brand-600', teal: 'bg-teal-50 text-teal-600', amber: 'bg-amber-50 text-amber-600', green: 'bg-emerald-50 text-emerald-600' };
  return (
    <Card className="flex items-center gap-4 p-4">
      {icon && <div className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', tones[tone])}>{icon}</div>}
      <div className="min-w-0">
        <div className="text-2xl font-bold leading-none">{value}</div>
        <div className="mt-1 truncate text-xs text-muted-foreground">{label}</div>
      </div>
    </Card>
  );
}

export function EmptyState({ title, text, action, icon }: { title: string; text?: string; action?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-card/50 px-6 py-12 text-center">
      {icon && <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">{icon}</div>}
      <p className="font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Stars({ rating, count, noRatingLabel, size = 'sm' }: { rating: number; count?: number; noRatingLabel?: string; size?: 'sm' | 'md' }) {
  const r = Number(rating) || 0;
  if (!r && noRatingLabel) return <span className="text-xs text-muted-foreground">{noRatingLabel}</span>;
  const px = size === 'md' ? 'h-5 w-5' : 'h-4 w-4';
  return (
    <span className="inline-flex items-center gap-1" dir="ltr" aria-label={`${r.toFixed(1)} / 5`}>
      <span className="flex">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star key={i} className={cn(px, i <= Math.round(r) ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} aria-hidden />
        ))}
      </span>
      <span className={cn('font-semibold', size === 'md' ? 'text-base' : 'text-xs')}>{r.toFixed(1)}</span>
      {count !== undefined && <span className="text-xs text-muted-foreground">({count})</span>}
    </span>
  );
}

export function Avatar({ name, src, size = 48, className }: { name: string; src?: string | null; size?: number; className?: string }) {
  const style = { width: size, height: size, fontSize: size * 0.36 };
  if (src) {
    return <Image src={src} alt={name} width={size} height={size} style={style} className={cn('shrink-0 rounded-full object-cover ring-2 ring-white', className)} />;
  }
  return (
    <span style={style} aria-hidden className={cn('flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-teal-500 font-semibold text-white ring-2 ring-white', className)}>
      {initials(name)}
    </span>
  );
}

export function VerifiedBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700 ring-1 ring-inset ring-teal-200">
      <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
      {label}
    </span>
  );
}

export function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-4">
      <dt className="w-40 shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 flex-1 whitespace-pre-line break-words text-sm font-medium">{children}</dd>
    </div>
  );
}

export const isFeatured = (until: string | null | undefined) => !!until && new Date(until).getTime() > Date.now();
