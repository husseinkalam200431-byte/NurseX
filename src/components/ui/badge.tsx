import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap', {
  variants: {
    tone: {
      neutral: 'bg-muted text-muted-foreground',
      blue: 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200',
      teal: 'bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-200',
      green: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
      amber: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
      red: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

export function Badge({ className, tone, ...props }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

const toneByStatus: Record<string, VariantProps<typeof badgeVariants>['tone']> = {
  pending: 'amber', pending_review: 'amber', unverified: 'neutral', open: 'blue', investigating: 'blue', scheduled: 'blue',
  accepted: 'green', verified: 'green', approved: 'green', completed: 'green', resolved: 'green', assigned: 'teal',
  rejected: 'red', expired: 'red', not_eligible: 'red', missing: 'neutral', ended: 'neutral', cancelled: 'neutral', withdrawn: 'neutral', dismissed: 'neutral', missed: 'red',
};
export function StatusBadge({ status, label }: { status: string; label: string }) {
  return <Badge tone={toneByStatus[status] ?? 'neutral'}>{label}</Badge>;
}
