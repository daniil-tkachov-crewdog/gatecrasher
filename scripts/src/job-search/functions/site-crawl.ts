// Web search branch, after the AI gave the companies (name + domain): scans each company's website, one company after
// another, one page after another, to find its job pages. No AI, no limits.
// For each domain:
// 1. Start: the home page only (plain http if https fails). No made-up URLs (no guessed /careers, /jobs, careers.<domain>,
//    sitemaps). If the home page redirects to another domain, that domain counts as the company's site too.
// 2. Scan, level by level: reads the home page, then every link it has, then every link those pages have, and so on
//    (plain GET; the browser tab for pages built by JavaScript, which also clicks "Next" / "Load more"), on the domain
//    and any of its subdomains that a page links to, until no new link is left. Links from the company's pages to its
//    area on a job platform (Greenhouse, Lever, Workday, Workable…) are followed too, inside that company's area only.
//    Duplicates (same URL after clean-up), files and links containing a removal word (Admin → Workflow → Web search
//    settings: terms, privacy, cookie…) are dropped.
// 3. Keyword filter: keeps a page only if it contains the job title and at least one more entry data keyword
//    (location, seniority, job type, business sector) — or only the job title when no other field is used.
// A company with no matching page is skipped.
import type { JobAdvert, SourceCompany, WorkflowContext } from '../../pipeline/types';
import { DEFAULT_LINK_REMOVAL_WORDS } from '../../shared/contracts';
import { collectLinks } from './browser-page';
import type { EntryLists } from './entry-data';
import { FILE_RE, decodeEntities, errText, getPage, hrefsOf, jobPostingOf, pageText, pageTitleOf, titleMatcher } from './page-utils';

export interface CrawlResult {
  company: SourceCompany;
  /** Pages that passed the keyword filter. */
  jobs: JobAdvert[];
  pagesRead: number;
}

/** Only so a server that never answers cannot hang the run forever. */
const NETWORK_SAFETY_MS = 60_000;
const JS_PAGE_TEXT_CHARS = 300;
const JS_PAGE_LINKS = 5;
/** Failed pages kept for the log (all are counted). */
const MAX_FAILED_LINES = 200;
const TRACKING_PARAM = /^(utm_|gclid$|fbclid$|msclkid$|mc_|_hs|_ga$|ref$|referrer$|source$|trk$)/i;

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Job platforms shared by many companies: a company's jobs are under host + first path segment (boards.greenhouse.io/acme). */
const SHARED_JOB_HOSTS = new Set([
  'boards.greenhouse.io', 'job-boards.greenhouse.io', 'job-boards.eu.greenhouse.io', 'jobs.lever.co', 'jobs.eu.lever.co',
  'apply.workable.com', 'jobs.ashbyhq.com', 'jobs.smartrecruiters.com', 'careers.smartrecruiters.com', 'jobs.jobvite.com',
]);
/** Job platforms that give each company its own subdomain (acme.recruitee.com, acme.wd3.myworkdayjobs.com). */
const COMPANY_JOB_HOST_RE = /\.(myworkdayjobs\.com|myworkdaysite\.com|recruitee\.com|bamboohr\.com|teamtailor\.com|jobs\.personio\.(de|com)|breezy\.hr|icims\.com|workable\.com|pinpointhq\.com|applytojob\.com|zohorecruit\.(com|eu)|freshteam\.com|jobs\.ashbyhq\.com|rippling-ats\.com|hire\.trakstar\.com|jobs\.gem\.com)$/i;

/** The part of a job platform that belongs to one company ("host/segment" or "host"), or null if not a job platform. */
export function jobPlatformScope(u: URL): string | null {
  const host = u.hostname.toLowerCase();
  if (SHARED_JOB_HOSTS.has(host)) {
    const seg = u.pathname.split('/').filter(Boolean)[0];
    return seg ? `${host}/${seg.toLowerCase()}` : null;
  }
  return COMPANY_JOB_HOST_RE.test(host) ? host : null;
}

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

/** Scans one company's website until no new link is left. */
async function crawlCompany(ctx: WorkflowContext, company: SourceCompany, groups: KeywordGroup[], removed: (u: URL) => boolean) {
  const domain = company.domain.toLowerCase().replace(/^www\./, '');
  // The company's own domains: its domain, plus the one its home page redirects to (company.co.uk → company.com).
  const domains = new Set([domain]);
  const onSite = (host: string): boolean => [...domains].some((d) => onDomain(host, d));
  // Job platform areas the company's own pages link to (its Greenhouse / Lever / Workday… jobs); followed like the site.
  const platformScopes = new Set<string>();
  const inScope = (u: URL): boolean => {
    if (onSite(u.hostname)) return true;
    const scope = jobPlatformScope(u);
    return !!scope && platformScopes.has(scope);
  };
  const known = new Set<string>();
  // Plain strings, not URL objects: a big site can queue tens of thousands of links.
  const queue: string[] = [];
  const dropped = { removalWord: 0, file: 0, duplicate: 0, offsite: 0 };
  const matches: { url: string; title: string; hit: string[] }[] = [];
  const failed: string[] = [];
  let failedCount = 0;
  const fail = (line: string): void => {
    failedCount++;
    if (failed.length < MAX_FAILED_LINES) failed.push(line);
  };
  let read = 0;
  let browserPages = 0;

  /** fromSite: the link is on one of the company's own pages (only those can open a job platform area). */
  const add = (raw: string, base: string, fromSite = true): void => {
    const u = normaliseUrl(raw, base);
    if (!u) return;
    if (!inScope(u)) {
      const scope = fromSite ? jobPlatformScope(u) : null;
      if (!scope) return void dropped.offsite++;
      platformScopes.add(scope);
    }
    if (FILE_RE.test(u.pathname)) return void dropped.file++;
    if (removed(u)) return void dropped.removalWord++;
    const key = dedupeKey(u);
    if (known.has(key)) return void dropped.duplicate++;
    known.add(key);
    queue.push(u.href);
  };

  // 1. Start: the home page only.
  const home = `https://${domain}`;
  add(home, home);
  let triedHttp = false;
  await ctx.log.add('search', `Website scan started: ${company.name}`, home);

  // 2 + 3. Breadth-first: pages in the order their links were found; collect links; keep a page if it passes the filter.
  let head = 0;
  while (head < queue.length && !ctx.signal.aborted) {
    if (!(await ctx.checkpoint())) break;
    const url = queue[head++]!;
    // Drop read entries now and then (shift() on a long array is slow).
    if (head >= 1000) {
      queue.splice(0, head);
      head = 0;
    }
    const pageUrl = new URL(url);
    let html = '';
    let text = '';
    let links: string[] = [];
    let finalUrl = url;
    try {
      const res = await getPage(url, ctx.signal, NETWORK_SAFETY_MS);
      finalUrl = res.url;
      // Not an HTML page (JSON, script…): nothing to read here, the browser tab loads it live below.
      if (!res.type || /html|xml/i.test(res.type)) {
        html = res.html;
        text = pageText(html);
        links = hrefsOf(html);
      }
    } catch (err) {
      if (ctx.signal.aborted) break;
      fail(`${url} — ${errText(err)}`);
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
        fail(`${url} (browser) — ${errText(err)}`);
      }
    }
    if (!html && !text) {
      // Home page not reachable over https: try plain http once.
      if (!read && !triedHttp && head >= queue.length) {
        triedHttp = true;
        queue.push(`http://${domain}`);
      }
      continue;
    }
    // The home page moved to another domain (company.co.uk → company.com): that domain is the company's site too.
    if (!read) {
      const host = new URL(finalUrl).hostname.toLowerCase().replace(/^www\./, '');
      if (!onSite(host) && !jobPlatformScope(new URL(finalUrl))) domains.add(host);
    }
    read++;
    const fromSite = onSite(new URL(finalUrl).hostname);
    for (const l of links) add(l, finalUrl, fromSite);

    const jp = html ? jobPostingOf(html) : null;
    const title = jp?.title || pageTitleOf(html);
    const hit = matchPage(`${title}\n${jp ? `${jp.title} ${jp.location}` : ''}\n${decodeURIComponent(pageUrl.pathname).replace(/[-_/]+/g, ' ')}\n${text}`, groups);
    if (hit) matches.push({ url, title, hit });
  }
  return { matches, read, known: known.size, browserPages, dropped, failed, failedCount, domains: [...domains], platforms: [...platformScopes] };
}

/** Scans every company, one after another. Returns the results so far if the run is stopped. */
/** Called for a company whose website could not be read (scan crashed, or pages failed and no job page was found). */
export type ScanErrorHandler = (company: SourceCompany, reason: string) => void;

export async function crawlCompanySites(ctx: WorkflowContext, companies: SourceCompany[], lists: EntryLists, removalWords: string[] = DEFAULT_LINK_REMOVAL_WORDS, onScanError?: ScanErrorHandler): Promise<CrawlResult[]> {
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
      const summary = `${r.read} pages read (${r.browserPages} in the browser), ${r.known} unique links found\nRemoved: ${d.duplicate} duplicates, ${d.removalWord} with a removal word, ${d.file} files, ${d.offsite} other websites` +
        (r.domains.length > 1 ? `\nCompany domains: ${r.domains.join(', ')}` : '') +
        (r.platforms.length ? `\nJob platforms followed: ${r.platforms.join(', ')}` : '');
      await task.end('done', { details: `${company.domain}\n${summary}` });
      if (r.failedCount) await ctx.log.add('error', `${r.failedCount} pages could not be read — ${company.name}`, r.failed.join('\n') + (r.failedCount > r.failed.length ? `\n… and ${r.failedCount - r.failed.length} more` : ''));
      if (!r.matches.length) {
        if (!r.read) onScanError?.(company, `Website could not be read: ${r.failed[0] ?? 'no page loaded'}`);
        else if (r.failedCount) onScanError?.(company, `No matching job adverts in ${r.read} pages read; ${r.failedCount} pages could not be read`);
        await ctx.log.add('data', `No job pages found, company skipped: ${company.name}`, summary);
        continue;
      }
      await ctx.log.add('data', `${r.matches.length} job pages found: ${company.name}`, r.matches.map((m) => `${m.title || '(no title)'} [${m.hit.join(', ')}]\n${m.url}`).join('\n'));
      results.push({ company, pagesRead: r.read, jobs: r.matches.map((m) => ({ url: m.url, company: company.name, title: m.title, location: '' })) });
    } catch (err) {
      if (ctx.signal.aborted) break;
      await task.end('failed', { details: `${company.domain}\n${errText(err)}` });
      onScanError?.(company, `Website scan failed: ${errText(err)}`);
    }
  }
  return results;
}
