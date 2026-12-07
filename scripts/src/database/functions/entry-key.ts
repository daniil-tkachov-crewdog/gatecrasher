import type { DbEntry, DbEntryInput } from '../types';

/** Same page = same key: no scheme, "www.", "#…", trailing "/" or letter case. */
export function pageKey(url: string): string {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    return (u.hostname.replace(/^www\./i, '') + u.pathname.replace(/\/+$/, '') + u.search).toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

/** Duplicate = same company name, website and career page (letter case, "www.", "#…", trailing "/" ignored). */
export const entryKey = (e: Pick<DbEntry, 'name' | 'domain' | 'careersUrl'>): string =>
  [e.name.trim().replace(/\s+/g, ' ').toLowerCase(), pageKey(e.domain), pageKey(e.careersUrl)].join('|');

/** New inputs split into fresh ones and duplicates (of `existing` or of earlier inputs in the same batch). */
export function splitDuplicates(existing: Pick<DbEntry, 'name' | 'domain' | 'careersUrl'>[], inputs: DbEntryInput[]): { fresh: DbEntryInput[]; skipped: DbEntryInput[] } {
  const seen = new Set(existing.map(entryKey));
  const fresh: DbEntryInput[] = [];
  const skipped: DbEntryInput[] = [];
  for (const i of inputs) {
    const k = entryKey(i);
    if (seen.has(k)) skipped.push(i);
    else {
      seen.add(k);
      fresh.push(i);
    }
  }
  return { fresh, skipped };
}

/** Ids of duplicate entries to remove (the oldest of each group is kept). */
export function duplicateIds(entries: Pick<DbEntry, 'id' | 'name' | 'domain' | 'careersUrl' | 'addedAt'>[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of [...entries].sort((x, y) => x.addedAt - y.addedAt)) {
    const k = entryKey(e);
    if (seen.has(k)) out.push(e.id);
    else seen.add(k);
  }
  return out;
}
