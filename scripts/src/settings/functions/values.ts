// Small value cleaners shared by the user settings and admin settings resolvers.
export type Obj = Record<string, unknown>;
export const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
export const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
export const str = (v: unknown, d: string): string => (typeof v === 'string' ? v : d);
/** A non-empty string, else the default (prompts must never be saved empty). */
export const text = (v: unknown, d: string, max = 50_000): string => (typeof v === 'string' && v.trim() ? v.slice(0, max) : d);
export const int = (v: unknown, d: number, min = 1, max = Number.MAX_SAFE_INTEGER): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d;
export const oneOf = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);

/** Keeps only the known boolean flags of a field-toggle section; missing flags fall back to the default. */
export function flags<T extends Record<string, boolean>>(saved: unknown, d: T): T {
  const s = obj(saved);
  return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, bool(s[k], v)])) as T;
}

/** A word list: trimmed, lowercased, de-duplicated; not an array = the default. */
export function words(v: unknown, d: string[], max = 500): string[] {
  if (!Array.isArray(v)) return [...d];
  return [...new Set(v.filter((w): w is string => typeof w === 'string').map((w) => w.trim().toLowerCase().slice(0, 100)).filter(Boolean))].slice(0, max);
}
