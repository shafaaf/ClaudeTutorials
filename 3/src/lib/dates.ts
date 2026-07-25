/**
 * Shared date helpers. Everything at rest is an ISO `YYYY-MM-DD` string;
 * conversion to a local `Date` always goes through y/m/d components (never
 * `new Date(isoString)` / `.toISOString()`) to avoid UTC/local timezone
 * off-by-one bugs — see architectural_patterns.md.
 */

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function todayISO(): string {
  return isoDate(new Date());
}

function toLocalDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Whole days from `fromISO` to `toISO` (positive when `toISO` is later). */
export function daysBetween(fromISO: string, toISO: string): number {
  const ms = toLocalDate(toISO).getTime() - toLocalDate(fromISO).getTime();
  return Math.round(ms / 86_400_000);
}

export function addDaysISO(iso: string, days: number): string {
  const d = toLocalDate(iso);
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

export function formatShortDate(iso: string): string {
  return toLocalDate(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
