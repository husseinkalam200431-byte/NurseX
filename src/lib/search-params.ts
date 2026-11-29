/** Parse a positive integer query param (or null). */
export function intParam(v: string | undefined, max = 1_000_000): number | null {
  if (!v || !/^\d{1,9}$/.test(v)) return null;
  const n = Number(v);
  return n > 0 && n <= max ? n : null;
}

/** Remove characters that have meaning inside PostgREST filter expressions / LIKE patterns. */
export function cleanKeyword(v: string, max = 60): string {
  return v.replace(/[%,()*\\:"']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Build a query string from params, overriding / dropping keys. */
export function buildQuery(base: Record<string, string>, overrides: Record<string, string | null> = {}): string {
  const merged: Record<string, string | null> = { ...base, ...overrides };
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(merged)) if (v) usp.set(k, v);
  const s = usp.toString();
  return s ? `?${s}` : '';
}
