import { Card } from '@/components/ui/card';

export function AuthShell({ title, subtitle, children, footer, wide }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  return (
    <div className="hero-bg">
      <div className={`container py-12 sm:py-16 ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
        <Card className="p-6 shadow-lift sm:p-8">
          <h1 className="text-2xl font-bold">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </Card>
        {footer && <p className="mt-5 text-center text-sm text-muted-foreground">{footer}</p>}
      </div>
    </div>
  );
}
