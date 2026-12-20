const AEST_OFFSET_MS = 10 * 60 * 60 * 1000; // Brisbane: UTC+10, no daylight saving

const p2 = (n: number) => String(n).padStart(2, "0");

/** dd-mm-yyyy */
export function fmtDate(ms: number): string {
  const d = new Date(ms + AEST_OFFSET_MS);
  return `${p2(d.getUTCDate())}-${p2(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`;
}

/** dd-mm-yyyy HH:mm AEST */
export function fmtStamp(ms: number): string {
  const d = new Date(ms + AEST_OFFSET_MS);
  return `${fmtDate(ms)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())} AEST`;
}

/** "21-12-2026 08:17 AEST" -> epoch ms (NaN if malformed) */
export function parseStamp(s: string): number {
  const m = /^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2}) AEST$/.exec(s);
  if (!m) return NaN;
  return Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]) - AEST_OFFSET_MS;
}

/** "21-12-2026 08:17 AEST" -> "21-12-2026 at 08:17 AEST" */
export function stampWithAt(s: string): string {
  return s.replace(" ", " at ");
}

/** Whole-cent arithmetic so GST never drifts. */
export const toCents = (dollars: number) => Math.round(dollars * 100);
export const gstCents = (exCents: number) => Math.round(exCents / 10);
export const incCents = (exCents: number) => exCents + gstCents(exCents);

export function money(cents: number): string {
  const neg = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg}A$${dollars}.${p2(abs % 100)}`;
}

export const moneyEx = (dollars: number) => money(toCents(dollars));
export const moneyInc = (dollars: number) => money(incCents(toCents(dollars)));

export function fmtDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${p2(s % 60).replace(/^0/, "")}s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}h ${m}m`;
}

export function firstName(full: string): string {
  return full.trim().split(/\s+/)[0] || "there";
}
