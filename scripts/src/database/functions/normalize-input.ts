import { JOB_SOURCE_OPTIONS } from '../../shared/contracts';
import type { DbEntryInput } from '../types';

export const withScheme = (url: string): string => (/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`);

export function validUrl(url: string): boolean {
  try {
    return new URL(withScheme(url)).hostname.includes('.');
  } catch {
    return false;
  }
}

/** Cleans one entry sent by the browser: known type, name, bare domain, https career page. Null if invalid. */
export function normalizeInput(raw: unknown): DbEntryInput | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const type = JOB_SOURCE_OPTIONS.find((o) => o.value === r.type)?.value;
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 300) : '';
  const domain = typeof r.domain === 'string' ? r.domain : '';
  const careers = typeof r.careersUrl === 'string' ? r.careersUrl : '';
  if (!type || !name || !validUrl(domain) || !validUrl(careers)) return null;
  return { type, name, domain: new URL(withScheme(domain)).hostname.replace(/^www\./, ''), careersUrl: withScheme(careers).slice(0, 2000) };
}
