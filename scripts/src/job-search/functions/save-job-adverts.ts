// "Save the job advert pages": job adverts found by the Job Search stage go to public.job_adverts (one row per user +
// URL; finding the same URL again keeps the first found_at and updates the rest). Ported from Job Spammer core/jobs/jobStore.ts.
import type { Db } from '../../shared/db';
import type { JobAdvert } from '../../pipeline/types';

/** Saves the adverts; returns how many were new. Throws on failure. */
export async function saveJobAdverts(db: Db, userId: string, jobs: JobAdvert[], runId?: string): Promise<number> {
  const unique = [...new Map(jobs.map((j) => [j.url, j])).values()];
  if (!unique.length) return 0;
  const { data: existing, error: readError } = await db
    .from('job_adverts')
    .select('url')
    .eq('user_id', userId)
    .in('url', unique.map((j) => j.url));
  if (readError) throw new Error(readError.message);
  const known = new Set((existing ?? []).map((r) => r.url as string));
  const { error } = await db.from('job_adverts').upsert(
    unique.map((j) => ({ user_id: userId, url: j.url, company: j.company, title: j.title, location: j.location, ...(runId ? { run_id: runId } : {}) })),
    { onConflict: 'user_id,url' },
  );
  if (error) throw new Error(error.message);
  return unique.filter((j) => !known.has(j.url)).length;
}
