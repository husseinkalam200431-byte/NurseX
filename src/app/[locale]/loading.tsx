/** Shown while any public page is loading. Bilingual, no data needed. */
export default function Loading() {
  return (
    <div className="container py-10" role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading… / جارٍ التحميل…</span>
      <div className="animate-pulse space-y-6" aria-hidden>
        <div className="h-8 w-1/2 max-w-md rounded-lg bg-muted" />
        <div className="h-4 w-2/3 max-w-xl rounded bg-muted" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-40 rounded-2xl bg-muted" />)}
        </div>
      </div>
    </div>
  );
}
