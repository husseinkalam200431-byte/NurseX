import Link from 'next/link';
import { cn } from '@/lib/utils';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn('h-9 w-9', className)} aria-hidden>
      <defs>
        <linearGradient id="nx-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1862d9" />
          <stop offset="1" stopColor="#27b0a6" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#nx-g)" />
      <path d="M17 9h6v8h8v6h-8v8h-6v-8H9v-6h8z" fill="#fff" />
    </svg>
  );
}

export function Logo({ href, className }: { href: string; className?: string }) {
  return (
    <Link href={href} className={cn('flex items-center gap-2.5 font-bold', className)} aria-label="NurseX">
      <LogoMark />
      <span className="text-xl tracking-tight" dir="ltr">
        Nurse<span className="text-teal-600">X</span>
      </span>
    </Link>
  );
}
