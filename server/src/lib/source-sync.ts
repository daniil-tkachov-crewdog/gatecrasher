// Background scraping of Database entries (career pages), at most 3 at a time per user. State is in memory:
// which entries are queued / being scraped. Results are written to company_sources. Ported from sourceDb.ts.
import type { SupabaseClient } from '@supabase/supabase-js';
import { crawlCareersPage } from '@gatecrasher/scripts/job-search';
import { userStore } from './store.js';

const PARALLEL_SCRAPES = 3;

interface Job {
  id: string;
  name: string;
  careersUrl: string;
  domain: string;
}

interface UserQueue {
  waiting: Job[];
  syncing: Set<string>;
  active: Set<string>;
}

const queues = new Map<string, UserQueue>();

const queueOf = (userId: string): UserQueue => {
  let q = queues.get(userId);
  if (!q) queues.set(userId, (q = { waiting: [], syncing: new Set(), active: new Set() }));
  return q;
};

/** Ids queued or being scraped, and those being scraped right now. */
export function syncStatus(userId: string): { syncing: string[]; active: string[] } {
  const q = queues.get(userId);
  return { syncing: q ? [...q.syncing] : [], active: q ? [...q.active] : [] };
}

async function scrape(db: SupabaseClient, userId: string, job: Job): Promise<void> {
  const log = userStore(db, userId).log;
  await log(`Database: scraping ${job.name}`, job.careersUrl);
  try {
    const r = await crawlCareersPage(job.careersUrl, job.domain);
    const { error } = await db
      .from('company_sources')
      .update({ jobs: r.links, last_synced_at: new Date().toISOString(), last_error: null })
      .eq('user_id', userId)
      .eq('id', job.id);
    if (error) throw error;
    const notes = [`${r.pages} pages read`, r.browserPages ? `${r.browserPages} in the browser` : '', r.failedPages ? `${r.failedPages} failed` : '', r.timedOut ? 'stopped at the time limit' : '']
      .filter(Boolean)
      .join(', ');
    await log(`Database: ${r.links.length} unique links found — ${job.name}`, notes);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db.from('company_sources').update({ last_error: message, last_synced_at: new Date().toISOString() }).eq('user_id', userId).eq('id', job.id);
    await log(`Database: could not scrape ${job.name}`, `${job.careersUrl}\n${message}`, 'error');
  }
}

function pump(db: SupabaseClient, userId: string): void {
  const q = queueOf(userId);
  while (q.active.size < PARALLEL_SCRAPES && q.waiting.length) {
    const job = q.waiting.shift()!;
    q.active.add(job.id);
    void scrape(db, userId, job).finally(() => {
      q.active.delete(job.id);
      q.syncing.delete(job.id);
      if (!q.syncing.size) queues.delete(userId);
      else pump(db, userId);
    });
  }
}

/** Queues entries for scraping; ones already queued are ignored. */
export function enqueue(db: SupabaseClient, userId: string, jobs: Job[]): void {
  const q = queueOf(userId);
  for (const j of jobs) {
    if (q.syncing.has(j.id)) continue;
    q.syncing.add(j.id);
    q.waiting.push(j);
  }
  if (!q.syncing.size) queues.delete(userId);
  else pump(db, userId);
}

/** Drops removed entries from the waiting list (a scrape already running finishes and its update hits no row). */
export function dequeue(userId: string, ids: string[]): void {
  const q = queues.get(userId);
  if (!q) return;
  const gone = new Set(ids);
  q.waiting = q.waiting.filter((j) => !gone.has(j.id));
  for (const id of ids) if (!q.active.has(id)) q.syncing.delete(id);
}
