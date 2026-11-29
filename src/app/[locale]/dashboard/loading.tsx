/** Shown while a dashboard page is loading (inside the dashboard layout, so the side navigation stays visible). */
export default function DashboardLoading() {
  return (
    <div role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading… / جارٍ التحميل…</span>
      <div className="animate-pulse space-y-6" aria-hidden>
        <div className="h-8 w-1/3 min-w-[10rem] rounded-lg bg-muted" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-2xl bg-muted" />)}
        </div>
        <div className="h-64 rounded-2xl bg-muted" />
      </div>
    </div>
  );
}
