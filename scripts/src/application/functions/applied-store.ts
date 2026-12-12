// Successful applications of each user (public.applications, one row per user + advert URL). A run skips adverts the
// user already applied to in any earlier run.
import type { Db } from '../../shared/db';

/** The advert URL as stored: no #fragment, no trailing slash. */
export function appliedKey(url: string): string {
  return url.trim().replace(/#.*$/, '').replace(/\/+$/, '');
}

/** URLs (as appliedKey) of the given adverts the user already applied to. Throws on failure. */
export async function appliedUrls(db: Db, userId: string, urls: string[]): Promise<Set<string>> {
  const keys = [...new Set(urls.map(appliedKey))];
  if (!keys.length) return new Set();
  const { data, error } = await db.from('applications').select('url').eq('user_id', userId).in('url', keys);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((r) => r.url as string));
}

/** Records a successful application (applying again to the same URL keeps the first row). Throws on failure. */
export async function recordApplied(db: Db, userId: string, job: { url: string; company: string; title?: string }, evidence: string): Promise<void> {
  const { error } = await db
    .from('applications')
    .upsert({ user_id: userId, url: appliedKey(job.url), company: job.company, title: job.title ?? '', evidence }, { onConflict: 'user_id,url', ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}

/** Same company and job title (letter case, spacing and punctuation ignored): the same job posted twice. */
export const sameJobKey = (job: { company: string; title?: string }): string =>
  `${job.company}|${job.title ?? ''}`.toLowerCase().replace(/[^\p{L}\p{N}|]+/gu, ' ').trim();
