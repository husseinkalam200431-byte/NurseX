'use client';

import { Button } from '@/components/ui/button';
import { useDict } from '@/components/dictionary-provider';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const dict = useDict();
  return (
    <div className="container flex min-h-[50vh] flex-col items-center justify-center py-20 text-center">
      <h1 className="text-2xl font-bold">{dict.errors.errorTitle}</h1>
      <p className="mt-2 text-muted-foreground">{dict.errors.errorText}</p>
      <Button className="mt-6" onClick={reset}>{dict.common.tryAgain}</Button>
    </div>
  );
}
