import { Alert } from '@/components/ui/alert';
import { PageHeader } from '@/components/common';
import type { Dictionary } from '@/lib/i18n/get-dictionary';

export function LegalPage({ dict, kind }: { dict: Dictionary; kind: 'privacy' | 'terms' }) {
  const doc = dict.legal[kind];
  return (
    <div className="container max-w-3xl py-12">
      <PageHeader title={doc.title} subtitle={dict.legal.updated} />
      <Alert tone="warning" className="mb-8">{dict.legal.reviewNote}</Alert>
      <div className="space-y-7">
        {doc.sections.map((s) => (
          <section key={s.h}>
            <h2 className="text-lg font-semibold">{s.h}</h2>
            <p className="mt-2 leading-relaxed text-muted-foreground">{s.p}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
