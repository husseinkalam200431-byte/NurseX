'use client';

/**
 * Last-resort error page, used when the whole application (including the layout) crashes.
 * It replaces the root layout, so it carries its own <html>/<body>, inline styles and both languages.
 * It never shows technical details to visitors.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: 'system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif', background: '#f8fafc', color: '#0f172a' }}>
        <main style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', textAlign: 'center' }}>
          <h1 style={{ fontSize: 28, margin: 0 }}>NurseX</h1>
          <h2 style={{ fontSize: 20, margin: '16px 0 4px' }}>Something went wrong</h2>
          <p style={{ margin: 0, color: '#475569' }}>An unexpected error occurred. Please try again.</p>
          <h2 dir="rtl" style={{ fontSize: 20, margin: '20px 0 4px' }}>حدث خطأ ما</h2>
          <p dir="rtl" style={{ margin: 0, color: '#475569' }}>حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.</p>
          <div style={{ display: 'flex', gap: 12, marginTop: 28, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button type="button" onClick={reset} style={{ padding: '12px 20px', borderRadius: 10, border: 0, background: '#0e7490', color: '#fff', fontSize: 16, cursor: 'pointer' }}>
              Try again / حاول مرة أخرى
            </button>
            {/* Plain <a> on purpose: global-error renders outside the app router, so <Link> is unavailable. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ padding: '12px 20px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#fff', color: '#0f172a', fontSize: 16, textDecoration: 'none' }}>
              Home / الرئيسية
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
