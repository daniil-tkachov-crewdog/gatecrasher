// Web search branch, after the AI gave the companies (name + domain): scans each company's website, one company after
// another, one page after another, to find its job pages. No AI, no limits.
// For each domain:
// 1. Start: the home page, common careers paths (/careers, /jobs, careers.<domain>, jobs.<domain>…), robots.txt
//    sitemaps and /sitemap.xml (sitemap index files are followed).
// 2. Scan: reads every page (plain GET; the browser tab for pages built by JavaScript, which also clicks "Next" /
//    "Load more") and collects every link on the domain and its subdomains, until no new link is left. Job-looking
//    URLs are read first. Duplicates (same URL after clean-up), files and links containing a removal word (Admin →
//    Workflow → Web search settings: terms, privacy, cookie…) are dropped.
// 3. Keyword filter: keeps a page only if it contains the job title and at least one more entry data keyword
//    (location, seniority, job type, business sector) — or only the job title when no other field is used.
// A company with no matching page is skipped.
import type { JobAdvert, SourceCompany, WorkflowContext } from '../../pipeline/types';
import { DEFAULT_LINK_REMOVAL_WORDS } from '../../shared/contracts';
import { collectLinks } from './browser-page';
import type { EntryLists } from './entry-data';
import { FILE_RE, JOB_URL_RE, decodeEntities, errText, getPage, hrefsOf, jobPostingOf, pageText, pageTitleOf, titleMatcher } from './page-utils';

export interface CrawlResult {
  company: SourceCompany;
  /** Pages that passed the keyword filter. */
  jobs: JobAdvert[];
  pagesRead: number;
}

/** Only so a server that never answers cannot hang the run forever. */
const NETWORK_SAFETY_MS = 60_000;
const CAREERS_PATHS = ['/careers', '/jobs', '/careers/jobs', '/vacancies', '/join-us', '/work-with-us', '/about/careers', '/en/careers'];
const CAREERS_SUBDOMAINS = ['careers', 'jobs'];
const JS_PAGE_TEXT_CHARS = 300;
const JS_PAGE_LINKS = 5;
const TRACKING_PARAM = /^(utm_|gclid$|fbclid$|msclkid$|mc_|_hs|_ga$|ref$|referrer$|source$|trk$)/i;

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function onDomain(host: string, domain: string): boolean {
  const h = host.toLowerCase().replace(/^www\./, '');
  return h === domain || h.endsWith(`.${domain}`);
}

/** Cleaned absolute URL (no hash, no tracking params, sorted query, no trailing slash), or null if not a web page. */
export function normaliseUrl(raw: string, base: string): URL | null {
  let u: URL;
  try {
    u = new URL(decodeEntities(raw.trim()), base);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol)) return null;
  u.hash = '';
  u.hostname = u.hostname.toLowerCase();
  for (const k of [...u.searchParams.keys()]) if (TRACKING_PARAM.test(k)) u.searchParams.delete(k);
  u.searchParams.sort();
  if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, '');
  return u;
}

/** Same page whatever the scheme or "www.". */
const dedupeKey = (u: URL): string => `${u.hostname.replace(/^www\./, '')}${u.pathname}${u.search}`.toLowerCase();

/** Matches a URL path that contains any removal word (case-insensitive). Empty list = nothing removed. */
export function removalMatcher(words: string[]): (u: URL) => boolean {
  const clean = words.map((w) => w.trim().toLowerCase()).filter(Boolean);
  if (!clean.length) return () => false;
  const re = new RegExp(clean.map(escapeRe).join('|'), 'i');
  return (u) => re.test(decodeURIComponent(u.pathname));
}

// ---------- keyword filter ----------

interface KeywordGroup {
  name: string;
  test: (text: string) => boolean;
}

/** Regex for one label: any spacing / hyphen between words ("Full-time" = "full time" = "fulltime"). */
function labelRe(label: string): RegExp {
  const words = label.toLowerCase().split(/[\s\-_/]+/).filter(Boolean).map(escapeRe);
  return new RegExp(`\\b${words.join('[\\s\\-_]?')}\\b`, 'i');
}

/** One group per used entry data field. */
export function keywordGroups(lists: EntryLists): KeywordGroup[] {
  const groups: KeywordGroup[] = [];
  const title = lists.JOB_TITLE[0];
  if (title) {
    const at = titleMatcher(title);
    groups.push({ name: 'job title', test: (t) => at(t) >= 0 });
  }
  const place = lists.LOCATION[0];
  if (place) {
    // "London, UK" → London or UK; one part is enough.
    const res = place.split(/[,;/()]|\s-\s/).map((p) => p.trim()).filter((p) => p.length >= 2).map(labelRe);
    if (res.length) groups.push({ name: 'location', test: (t) => res.some((r) => r.test(t)) });
  }
  const any = (name: string, labels: string[]): void => {
    // "Entry level" also matches "Entry"; "Trainee program" also "Trainee".
    const res = labels.flatMap((l) => [labelRe(l), labelRe(l.split(/\s+/)[0]!)]);
    if (res.length) groups.push({ name, test: (t) => res.some((r) => r.test(t)) });
  };
  any('seniority', lists.SENIORITY);
  any('job type', lists.JOB_TYPE);
  if (lists.SECTOR[0]) any('business sector', [lists.SECTOR[0]]);
  return groups;
}

/** Names of the matched keywords, or null if the page does not pass: job title + one more (when other fields are used). */
export function matchPage(text: string, groups: KeywordGroup[]): string[] | null {
  if (!groups.length) return null;
  const hit = groups.filter((g) => g.test(text)).map((g) => g.name);
  if (groups.some((g) => g.name === 'job title') && !hit.includes('job title')) return null;
  return hit.length >= Math.min(2, groups.length) ? hit : null;
}

// ---------- scan ----------

interface QueueItem {
  url: URL;
  score: number;
}

/** Higher = read sooner: job-looking URLs, careers subdomains. */
function scoreOf(u: URL, domain: string): number {
  let s = 0;
  if (JOB_URL_RE.test(u.pathname)) s += 4;
  if (/^(careers|jobs)\./.test(u.hostname) && onDomain(u.hostname, domain)) s += 3;
  return s;
}

async function sitemapUrls(ctx: WorkflowContext, origins: string[]): Promise<string[]> {
  const queue: string[] = [];
  for (const o of origins) {
    queue.push(`${o}/sitemap.xml`);
    try {
      const { html } = await getPage(`${o}/robots.txt`, ctx.signal, NETWORK_SAFETY_MS);
      for (const m of html.matchAll(/^\s*sitemap:\s*(\S+)/gim)) if (m[1]) queue.push(m[1]);
    } catch {
      /* no robots.txt */
    }
  }
  const seen = new Set<string>();
  const out: string[] = [];
  while (queue.length && !ctx.signal.aborted) {
    const sm = queue.shift()!;
    if (seen.has(sm)) continue;
    seen.add(sm);
    let xml: string;
    try {
      xml = (await getPage(sm, ctx.signal, NETWORK_SAFETY_MS)).html;
    } catch {
      continue;
    }
    const locs = [...xml.matchAll(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi)].map((m) => decodeEntities(m[1] ?? '').trim());
    if (/<sitemapindex/i.test(xml)) queue.push(...locs);
    else out.push(...locs);
  }
  return out;
}

/** Scans one company's website until no new link is left. */
async function crawlCompany(ctx: WorkflowContext, company: SourceCompany, groups: KeywordGroup[], removed: (u: URL) => boolean) {
  const domain = company.domain.toLowerCase().replace(/^www\./, '');
  const known = new Set<string>();
  const queue: QueueItem[] = [];
  const dropped = { removalWord: 0, file: 0, duplicate: 0, offsite: 0 };
  const matches: { url: string; title: string; hit: string[] }[] = [];
  const failed: string[] = [];
  let read = 0;
  let browserPages = 0;

  const add = (raw: string, base: string): void => {
    const u = normaliseUrl(raw, base);
    if (!u) return;
    if (!onDomain(u.hostname, domain)) return void dropped.offsite++;
    if (FILE_RE.test(u.pathname)) return void dropped.file++;
    if (removed(u)) return void dropped.removalWord++;
    const key = dedupeKey(u);
    if (known.has(key)) return void dropped.duplicate++;
    known.add(key);
    queue.push({ url: u, score: scoreOf(u, domain) });
  };

  // 1. Start points.
  const home = `https://${domain}`;
  add(home, home);
  if (company.careersUrl) add(company.careersUrl, home);
  for (const p of CAREERS_PATHS) add(`${home}${p}`, home);
  for (const sub of CAREERS_SUBDOMAINS) add(`https://${sub}.${domain}`, home);
  for (const loc of await sitemapUrls(ctx, [home, `https://www.${domain}`])) add(loc, home);
  await ctx.log.add('search', `Website scan started: ${company.name} — ${known.size} start URLs`, queue.map((i) => i.url.href).join('\n'));

  // 2 + 3. One page after another, best first; collect its links; keep it if it passes the keyword filter.
  while (queue.length && !ctx.signal.aborted) {
    if (!(await ctx.checkpoint())) break;
    let best = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i]!.score > queue[best]!.score) best = i;
    const item = queue.splice(best, 1)[0]!;
    const url = item.url.href;
    let html = '';
    let text = '';
    let links: string[] = [];
    let finalUrl = url;
    try {
      const res = await getPage(url, ctx.signal, NETWORK_SAFETY_MS);
      // Not an HTML page (JSON, script…): nothing to read here, the browser tab loads it live below.
      if (!res.type || /html|xml/i.test(res.type)) {
        html = res.html;
        text = pageText(html);
        links = hrefsOf(html);
      }
    } catch (err) {
      if (ctx.signal.aborted) break;
      failed.push(`${url} — ${errText(err)}`);
    }
    // Plain download failed, was not HTML, or the page is built by JavaScript: load it live in the app's Browser tab
    // (the run's tab the user watches) and scrape it there.
    if (text.length < JS_PAGE_TEXT_CHARS || links.length < JS_PAGE_LINKS) {
      browserPages++;
      try {
        const page = await ctx.page();
        const res = await collectLinks(page, url, ctx.signal);
        links = [...links, ...res.links.map((l) => l.url)];
        text = ((await page.evaluate(`document.body ? document.body.innerText : ''`)) as string).replace(/\s+/g, ' ').trim() || text;
        finalUrl = page.url() || url;
      } catch (err) {
        if (ctx.signal.aborted) break;
        failed.push(`${url} (browser) — ${errText(err)}`);
      }
    }
    if (!html && !text) continue;
    read++;
    for (const l of links) add(l, finalUrl);

    const jp = html ? jobPostingOf(html) : null;
    const title = jp?.title || pageTitleOf(html);
    const hit = matchPage(`${title}\n${jp ? `${jp.title} ${jp.location}` : ''}\n${decodeURIComponent(item.url.pathname).replace(/[-_/]+/g, ' ')}\n${text}`, groups);
    if (hit) matches.push({ url, title, hit });
  }
  return { matches, read, known: known.size, browserPages, dropped, failed };
}

/** Scans every company, one after another. Returns the results so far if the run is stopped. */
export async function crawlCompanySites(ctx: WorkflowContext, companies: SourceCompany[], lists: EntryLists, removalWords: string[] = DEFAULT_LINK_REMOVAL_WORDS): Promise<CrawlResult[]> {
  const groups = keywordGroups(lists);
  const removed = removalMatcher(removalWords);
  await ctx.log.add(
    'system',
    'Website scan',
    [
      `Keywords: ${groups.map((g) => g.name).join(', ') || 'none (nothing will match)'} — job title + at least one more`,
      `Links removed when they contain: ${removalWords.join(', ') || 'nothing'}`,
    ].join('\n'),
  );

  const results: CrawlResult[] = [];
  for (const [i, company] of companies.entries()) {
    if (!(await ctx.checkpoint())) break;
    const task = await ctx.log.task('search', `Website scan ${i + 1}/${companies.length}: ${company.name}`, company.domain);
    try {
      const r = await crawlCompany(ctx, company, groups, removed);
      if (ctx.signal.aborted) break;
      const d = r.dropped;
      const summary = `${r.read} pages read (${r.browserPages} in the browser), ${r.known} unique links found\nRemoved: ${d.duplicate} duplicates, ${d.removalWord} with a removal word, ${d.file} files, ${d.offsite} other websites`;
      await task.end('done', { details: `${company.domain}\n${summary}` });
      if (r.failed.length) await ctx.log.add('error', `${r.failed.length} pages could not be read — ${company.name}`, r.failed.join('\n'));
      if (!r.matches.length) {
        await ctx.log.add('data', `No job pages found, company skipped: ${company.name}`, summary);
        continue;
      }
      await ctx.log.add('data', `${r.matches.length} job pages found: ${company.name}`, r.matches.map((m) => `${m.title || '(no title)'} [${m.hit.join(', ')}]\n${m.url}`).join('\n'));
      results.push({ company, pagesRead: r.read, jobs: r.matches.map((m) => ({ url: m.url, company: company.name, title: m.title, location: '' })) });
    } catch (err) {
      if (ctx.signal.aborted) break;
      await task.end('failed', { details: `${company.domain}\n${errText(err)}` });
    }
  }
  return results;
}
