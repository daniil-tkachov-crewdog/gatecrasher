// "Database Search" branch: no AI. Step 2 "Get the Database data" — the stored links of every non-frozen Database
// entry of the "Where to look" type. Step 3 "Filter out unsuitable jobs" — GETs each link and keeps it only if the
// page matches the Dashboard criteria (script). Step 4 "Verify the job is live" — opens each kept page in the
// browser; kept only if it loads with no error. Ported from Job Spammer steps/databaseSearch.ts.
import { JOB_SOURCE_OPTIONS, jobSourceWords, type DbEntry } from '../../shared/contracts';
import type { JobAdvert, WorkflowContext } from '../../pipeline/types';
import { navigate } from './browser-page';
import type { EntryLists } from './entry-data';
import { FILE_RE, JUNK_URL_RE, errText, getPage, jobPostingOf, pageText, pageTitleOf, pool, titleMatcher } from './page-utils';

const GET_TIMEOUT_MS = 20_000;
const GET_CONCURRENCY = 6;
const VERIFY_TIMEOUT_MS = 45_000;

const SENIORITY_WORDS: Record<string, RegExp> = {
  'Trainee program': /\b(trainee|intern(ship)?|apprentice|graduate)\b/i,
  'Entry level': /\b(entry[- ]level|graduate|trainee)\b/i,
  Junior: /\b(junior|jr\.?)\b/i,
  Mid: /\b(mid[- ]?level|intermediate)\b/i,
  Senior: /\b(senior|sr\.?)\b/i,
  Lead: /\b(lead|principal|head of|manager)\b/i,
};

const JOB_TYPE_GROUPS: Record<string, RegExp>[] = [
  { 'Full-time': /\bfull[- ]?time\b|\bpermanent\b/i, 'Part-time': /\bpart[- ]?time\b/i, Contract: /\bcontract(or)?\b|\bfixed[- ]term\b|\btemporary\b/i },
  { Remote: /\bremote\b|\bwork from home\b|\bwfh\b/i, 'On-site': /\bon[- ]?site\b|\bin[- ]office\b/i, Hybrid: /\bhybrid\b/i },
];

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

/** Script-only check of one page against the Dashboard criteria. */
export function judgePage(html: string, lists: EntryLists): Verdict {
  const posting = jobPostingOf(html);
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  const title = (posting?.title || (h1 ? pageText(h1) : '') || pageTitleOf(html)).trim();
  const heading = [posting?.title, h1 ? pageText(h1) : '', pageTitleOf(html)].filter(Boolean).join(' | ');
  const text = pageText(html);

  const wanted = lists.JOB_TITLE[0];
  if (wanted && titleMatcher(wanted)(heading) < 0) return { keep: false, reason: `title does not match "${wanted}"` };

  const loc = lists.LOCATION[0];
  if (loc) {
    const words = locationWords(loc);
    const where = `${posting?.location ?? ''} ${text}`.toLowerCase();
    if (words.length && !words.some((w) => where.includes(w))) return { keep: false, reason: `location "${loc}" not found` };
  }

  if (lists.SENIORITY.length) {
    const named = Object.entries(SENIORITY_WORDS).filter(([, re]) => re.test(heading)).map(([label]) => label);
    if (named.length && !named.some((n) => lists.SENIORITY.includes(n))) return { keep: false, reason: `seniority is ${named.join(' / ')}` };
  }

  for (const group of JOB_TYPE_GROUPS) {
    const chosen = lists.JOB_TYPE.filter((t) => t in group);
    if (!chosen.length) continue;
    const named = Object.entries(group).filter(([, re]) => re.test(text)).map(([label]) => label);
    if (named.length && !named.some((n) => chosen.includes(n))) return { keep: false, reason: `job type is ${named.join(' / ')}` };
  }
  return { keep: true, title };
}

/** Returns the live job adverts, or null if the branch failed or was stopped. */
export async function runDatabaseSearch(ctx: WorkflowContext, lists: EntryLists): Promise<JobAdvert[] | null> {
  const source = ctx.settings.source;
  const w = jobSourceWords(source);
  const sourceLabel = JOB_SOURCE_OPTIONS.find((o) => o.value === source)?.label ?? source;

  // ---- Step 2: Get the Database data ----
  if (!(await ctx.checkpoint())) return null;
  const step2 = await ctx.log.task('system', 'Step 2: Get the Database data', `Where to look: ${sourceLabel}`);
  const ofType = (await ctx.databaseEntries()).filter((e) => e.type === source);
  const frozen = ofType.filter((e) => e.frozen);
  const active = ofType.filter((e) => !e.frozen);
  if (frozen.length) await ctx.log.add('data', `Database: ${frozen.length} frozen ${w.many} skipped`, frozen.map((e) => e.name).join('\n'));
  const seen = new Set<string>();
  const links: { url: string; entry: DbEntry }[] = [];
  let junk = 0;
  for (const entry of active) {
    for (const url of entry.jobs) {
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
  const criteria = [
    lists.JOB_TITLE.length ? `Job title: ${lists.JOB_TITLE.join(', ')}` : '',
    lists.LOCATION.length ? `Location: ${lists.LOCATION.join(', ')}` : '',
    lists.SENIORITY.length ? `Seniority: ${lists.SENIORITY.join(', ')}` : '',
    lists.JOB_TYPE.length ? `Job type: ${lists.JOB_TYPE.join(', ')}` : '',
  ].filter(Boolean);
  const step3 = await ctx.log.task('system', 'Step 3: Filter out unsuitable jobs', `${links.length} pages — script only, no AI\n${criteria.join('\n') || 'No criteria'}`);
  const kept: PageInfo[] = [];
  const rejected: string[] = [];
  await pool(links, GET_CONCURRENCY, ctx.signal, async (link) => {
    if (!(await ctx.checkpoint())) return;
    try {
      const { html, type } = await getPage(link.url, ctx.signal, GET_TIMEOUT_MS);
      if (type && !/html/i.test(type)) {
        rejected.push(`${link.url} — not a web page (${type})`);
        return;
      }
      const v = judgePage(html, lists);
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
  const step4 = await ctx.log.task('system', 'Step 4: Verify the job is live', `${kept.length} pages`);
  const live: PageInfo[] = [];
  for (const page of kept) {
    if (!(await ctx.checkpoint())) return null;
    try {
      const code = await navigate(await ctx.page(), page.url, VERIFY_TIMEOUT_MS);
      if (code >= 400) {
        await ctx.log.add('data', `Not live (HTTP ${code}): ${page.title || page.url}`, page.url);
        continue;
      }
      live.push(page);
      await ctx.log.add('data', `Live: ${page.title || page.url} — ${page.entry.name}`, page.url);
    } catch (err) {
      if (ctx.signal.aborted) return null;
      await ctx.log.add('data', `Not live (${errText(err)}): ${page.title || page.url}`, page.url);
    }
  }
  await step4.end('done', { details: `${live.length} of ${kept.length} job adverts are live` });
  return live.map((p) => ({ url: p.url, company: p.entry.name, title: p.title, location: p.location }));
}
