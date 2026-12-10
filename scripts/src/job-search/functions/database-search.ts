// "Database Search" branch: no AI. Settings in Admin → Workflow.
// 2.2.1 "Database search" — the stored links of every non-frozen Database entry of the "Where to look" type (entries
//       not synced for longer than the admin limit are skipped; at most N links per entry).
// 2.2.2 "Filter out unsuitable jobs" — GETs each link and keeps it only if the page matches the Dashboard criteria the
//       admin ticked (job title, location, seniority, job type, sector), using the admin word lists (script).
// 2.2.3 "Job verification" — opens each kept page in the browser; kept only if it loads with no error, is a job advert
//       and has an apply form, Apply button or apply email (verify-job.ts). Ported from Job Spammer steps/databaseSearch.ts.
import { JOB_SOURCE_OPTIONS, JOB_TYPE_GROUPS, JOB_TYPE_OPTIONS, SENIORITY_OPTIONS, jobSourceWords, type DbEntry, type DbFilterStepSettings } from '../../shared/contracts';
import { ADMIN_DEFAULTS } from '../../settings/defaults';
import type { JobAdvert, WorkflowContext } from '../../pipeline/types';
import { verifyJobs } from './verify-job';
import type { EntryLists } from './entry-data';
import { FILE_RE, JUNK_URL_RE, errText, getPage, jobPostingOf, pageText, pageTitleOf, pool, titleMatcher } from './page-utils';

const DAY_MS = 86_400_000;

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whole-word regex for a word list; spaces and hyphens match each other ("full time" = "full-time"). Null if empty. */
export function wordsRe(words: string[]): RegExp | null {
  const clean = words.map((w) => w.trim().toLowerCase()).filter(Boolean);
  if (!clean.length) return null;
  return new RegExp(`\\b(?:${clean.map((w) => escapeRe(w).replace(/[\s-]+/g, '[\\s-]?')).join('|')})\\b`, 'i');
}

const labelOf = <T extends string>(options: { value: T; label: string }[], value: T): string => options.find((o) => o.value === value)?.label ?? value;

interface PageInfo {
  url: string;
  entry: DbEntry;
  title: string;
  location: string;
}

export type Verdict = { keep: true; title: string } | { keep: false; reason: string };

const locationWords = (loc: string): string[] => {
  const first = (loc.split(/[,(]/)[0] ?? '').trim().toLowerCase();
  return first ? [first] : [];
};

/** Script-only check of one page against the Dashboard criteria the admin ticked. */
export function judgePage(html: string, lists: EntryLists, filter: DbFilterStepSettings = ADMIN_DEFAULTS.dbFilter()): Verdict {
  const on = filter.match;
  const posting = jobPostingOf(html);
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  const title = (posting?.title || (h1 ? pageText(h1) : '') || pageTitleOf(html)).trim();
  const heading = [posting?.title, h1 ? pageText(h1) : '', pageTitleOf(html)].filter(Boolean).join(' | ');
  const text = pageText(html);

  const wanted = lists.JOB_TITLE[0];
  if (on.jobTitle && wanted && titleMatcher(wanted)(heading) < 0) return { keep: false, reason: `title does not match "${wanted}"` };

  const loc = lists.LOCATION[0];
  if (on.location && loc) {
    const words = locationWords(loc);
    const where = `${posting?.location ?? ''} ${text}`.toLowerCase();
    if (words.length && !words.some((w) => where.includes(w))) return { keep: false, reason: `location "${loc}" not found` };
  }

  if (on.seniority && lists.SENIORITY.length) {
    const named = SENIORITY_OPTIONS.filter((o) => wordsRe(filter.seniorityWords[o.value])?.test(heading)).map((o) => o.label);
    if (named.length && !named.some((n) => lists.SENIORITY.includes(n))) return { keep: false, reason: `seniority is ${named.join(' / ')}` };
  }

  if (on.jobTypes) {
    for (const group of JOB_TYPE_GROUPS) {
      const labels = group.map((t) => labelOf(JOB_TYPE_OPTIONS, t));
      const chosen = lists.JOB_TYPE.filter((t) => labels.includes(t));
      if (!chosen.length) continue;
      const named = group.filter((t) => wordsRe(filter.jobTypeWords[t])?.test(text)).map((t) => labelOf(JOB_TYPE_OPTIONS, t));
      if (named.length && !named.some((n) => chosen.includes(n))) return { keep: false, reason: `job type is ${named.join(' / ')}` };
    }
  }

  const sector = lists.SECTOR[0];
  if (on.sector && sector && !wordsRe([sector])?.test(text)) return { keep: false, reason: `business sector "${sector}" not found` };
  return { keep: true, title };
}

/** Returns the live job adverts, or null if the branch failed or was stopped. */
export async function runDatabaseSearch(ctx: WorkflowContext, lists: EntryLists): Promise<JobAdvert[] | null> {
  const source = ctx.settings.source;
  const w = jobSourceWords(source);
  const sourceLabel = JOB_SOURCE_OPTIONS.find((o) => o.value === source)?.label ?? source;

  // ---- Step 2: Get the Database data ----
  if (!(await ctx.checkpoint())) return null;
  const step2 = await ctx.log.task('system', 'Step 2.2.1: Database search', `Where to look: ${sourceLabel}`);
  const opts = ctx.settings.dbSearch;
  const ofType = (await ctx.databaseEntries()).filter((e) => e.type === source);
  const frozen = ofType.filter((e) => e.frozen);
  const fresh = (e: DbEntry): boolean => !opts.maxAgeDays || (!!e.lastSyncedAt && Date.now() - e.lastSyncedAt <= opts.maxAgeDays * DAY_MS);
  const stale = ofType.filter((e) => !e.frozen && !fresh(e));
  const active = ofType.filter((e) => !e.frozen && fresh(e));
  if (frozen.length) await ctx.log.add('data', `Database: ${frozen.length} frozen ${w.many} skipped`, frozen.map((e) => e.name).join('\n'));
  if (stale.length) await ctx.log.add('data', `Database: ${stale.length} ${w.many} not synced in the last ${opts.maxAgeDays} days skipped`, stale.map((e) => e.name).join('\n'));
  const seen = new Set<string>();
  const links: { url: string; entry: DbEntry }[] = [];
  let junk = 0;
  for (const entry of active) {
    for (const url of opts.maxLinksPerEntry ? entry.jobs.slice(0, opts.maxLinksPerEntry) : entry.jobs) {
      if (seen.has(url)) continue;
      seen.add(url);
      try {
        const path = new URL(url).pathname;
        if (JUNK_URL_RE.test(path) || FILE_RE.test(path)) {
          junk++;
          continue;
        }
      } catch {
        junk++;
        continue;
      }
      links.push({ url, entry });
    }
  }
  await ctx.log.add(
    'data',
    `Database data: ${links.length} links from ${active.length} ${w.many}`,
    active.map((e) => `${e.name} — ${e.careersUrl} — ${e.jobs.length} links${e.lastSyncedAt ? '' : ' (never synced)'}`).join('\n') || `No active ${w.many} of type "${sourceLabel}" in the Database`,
  );
  if (junk) await ctx.log.add('data', `Database: ${junk} non-job links dropped (terms, privacy, files…)`);
  if (!active.length) {
    await step2.end('failed', { details: `No active ${w.many} in the Database` });
    await ctx.log.add('error', `Workflow ended: the Database has no active ${w.many} (${sourceLabel})`);
    return null;
  }
  await step2.end('done', { details: `${links.length} links from ${active.length} ${w.many}` });

  // ---- Step 3: Filter out unsuitable jobs (script only) ----
  if (!(await ctx.checkpoint())) return null;
  const filter = ctx.settings.dbFilter;
  const criteria = [
    filter.match.jobTitle && lists.JOB_TITLE.length ? `Job title: ${lists.JOB_TITLE.join(', ')}` : '',
    filter.match.location && lists.LOCATION.length ? `Location: ${lists.LOCATION.join(', ')}` : '',
    filter.match.seniority && lists.SENIORITY.length ? `Seniority: ${lists.SENIORITY.join(', ')}` : '',
    filter.match.jobTypes && lists.JOB_TYPE.length ? `Job type: ${lists.JOB_TYPE.join(', ')}` : '',
    filter.match.sector && lists.SECTOR.length ? `Business sector: ${lists.SECTOR.join(', ')}` : '',
  ].filter(Boolean);
  const step3 = await ctx.log.task('system', 'Step 2.2.2: Filter out unsuitable jobs', `${links.length} pages — script only, no AI\n${criteria.join('\n') || 'No criteria'}`);
  const kept: PageInfo[] = [];
  const rejected: string[] = [];
  await pool(links, opts.concurrency, ctx.signal, async (link) => {
    if (!(await ctx.checkpoint())) return;
    try {
      const { html, type } = await getPage(link.url, ctx.signal, opts.timeoutSec * 1000);
      if (type && !/html/i.test(type)) {
        rejected.push(`${link.url} — not a web page (${type})`);
        return;
      }
      const v = judgePage(html, lists, filter);
      if (v.keep) {
        kept.push({ url: link.url, entry: link.entry, title: v.title, location: lists.LOCATION[0] ?? '' });
        await ctx.log.add('data', `Kept: ${v.title || link.url} — ${link.entry.name}`, link.url);
      } else rejected.push(`${link.url} — ${v.reason}`);
    } catch (err) {
      if (!ctx.signal.aborted) rejected.push(`${link.url} — could not read (${errText(err)})`);
    }
  });
  if (ctx.signal.aborted) return null;
  await ctx.log.add('data', `Filter: ${rejected.length} pages dropped`, rejected.join('\n') || 'None');
  await step3.end('done', { details: `${kept.length} of ${links.length} pages match the criteria` });

  // ---- Step 4: Verify the job is live ----
  if (!(await ctx.checkpoint())) return null;
  const step4 = await ctx.log.task('system', 'Step 2.2.3: Job verification', `${kept.length} pages — live, a job advert, a way to apply`);
  const live = await verifyJobs(ctx, kept.map((p) => ({ url: p.url, company: p.entry.name, title: p.title, location: p.location })), lists);
  if (!live) return null;
  await step4.end('done', { details: `${live.length} of ${kept.length} job adverts are live with a way to apply` });
  return live;
}
