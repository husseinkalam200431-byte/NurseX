import * as React from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '@/lib/utils';

const styles = {
  error: 'border-red-200 bg-red-50 text-red-800',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  info: 'border-brand-200 bg-brand-50 text-brand-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
};
const icons = { error: AlertCircle, success: CheckCircle2, info: Info, warning: AlertCircle };

export function Alert({ tone = 'info', className, children }: { tone?: keyof typeof styles; className?: string; children: React.ReactNode }) {
  const Icon = icons[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('flex items-start gap-2 rounded-xl border px-3.5 py-3 text-sm', styles[tone], className)}>
      <Icon className="mt-0.5 h-4 w-4" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
