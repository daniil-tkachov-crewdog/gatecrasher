// Web search branch, after the AI gave the companies (name + domain): finds each company's job adverts by browsing its
// website like a person, guided by the AI. One company after another, in the run's Browser tab.
// For each company:
// 1. The browser opens the home page (plain http if https fails). If it redirects to another domain, that domain is
//    the company's site too.
// 2. Job search field: if the page has one (Settings: words that mark a job search field / a location field), the
//    script types the job title (and the location) and presses Enter; the results page is read next. Once per website.
// 3. The page's links are collected ("Next" / "Load more" followed up to Settings: pages), noise removed (other
//    websites, files, removal words, pages already opened) and sent to the AI, numbered, with the page title and the
//    start of its text. Links to the company's own area on a job platform (Greenhouse, Lever, Workday…) are kept.
// 4. The AI answers which links are matching job adverts and which links to open next, best first. The browser opens
//    the best one; links it ranked but did not open are kept as fallbacks (when a page fails or leads nowhere).
// 5. Until the AI says it is done, no link is left, or Settings: most pages per website is reached.
import type { Page } from 'playwright-core';
import type { JobAdvert, SourceCompany, WorkflowContext } from '../../pipeline/types';
import type { JsonFormat } from '../../shared/ai';
import { fillTemplate } from '../../shared/template';
import { linksOfOpenPage, navigate, pageSummary, settle, useJobSearchField, type PageLink } from './browser-page';
import type { EntryValues } from './entry-data';
import { FILE_RE, JOB_URL_RE, aiLabel, decodeEntities, errText, extractJson, stepAi } from './page-utils';

export interface CompanySearchResult {
  company: SourceCompany;
  jobs: JobAdvert[];
  pagesRead: number;
}

/** Called for a company whose website could not be read. */
export type ScanErrorHandler = (company: SourceCompany, reason: string) => void;

const PAGE_TEXT_CHARS = 1500;
const MAX_FAILED_LINES = 50;
const TRACKING_PARAM = /^(utm_|gclid$|fbclid$|msclkid$|mc_|_hs|_ga$|ref$|referrer$|source$|trk$)/i;

// ---------- URLs ----------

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
export const dedupeKey = (u: URL): string => `${u.hostname.replace(/^www\./, '')}${u.pathname}${u.search}`.toLowerCase();

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Matches a URL path that contains any removal word (case-insensitive). Empty list = nothing removed. */
export function removalMatcher(words: string[]): (u: URL) => boolean {
  const clean = words.map((w) => w.trim().toLowerCase()).filter(Boolean);
  if (!clean.length) return () => false;
  const re = new RegExp(clean.map(escapeRe).join('|'), 'i');
  return (u) => {
    let path = u.pathname;
    try {
      path = decodeURIComponent(path);
    } catch {
      /* keep it encoded */
    }
    return re.test(path);
  };
}

const onDomain = (host: string, domain: string): boolean => {
  const h = host.toLowerCase().replace(/^www\./, '');
  return h === domain || h.endsWith(`.${domain}`);
};

/** Job platforms shared by many companies: a company's jobs are under host + first path segment (boards.greenhouse.io/acme). */
const SHARED_JOB_HOSTS = new Set([
  'boards.greenhouse.io', 'job-boards.greenhouse.io', 'job-boards.eu.greenhouse.io', 'jobs.lever.co', 'jobs.eu.lever.co',
  'apply.workable.com', 'jobs.ashbyhq.com', 'jobs.smartrecruiters.com', 'careers.smartrecruiters.com', 'jobs.jobvite.com',
]);
/** Job platforms that give each company its own subdomain (acme.recruitee.com, acme.wd3.myworkdayjobs.com). */
const COMPANY_JOB_HOST_RE = /\.(myworkdayjobs\.com|myworkdaysite\.com|recruitee\.com|bamboohr\.com|teamtailor\.com|jobs\.personio\.(de|com)|breezy\.hr|icims\.com|workable\.com|pinpointhq\.com|applytojob\.com|zohorecruit\.(com|eu)|freshteam\.com|rippling-ats\.com|hire\.trakstar\.com|jobs\.gem\.com)$/i;

/** The part of a job platform that belongs to one company ("host/segment" or "host"), or null if not a job platform. */
export function jobPlatformScope(u: URL): string | null {
  const host = u.hostname.toLowerCase();
  if (SHARED_JOB_HOSTS.has(host)) {
    const seg = u.pathname.split('/').filter(Boolean)[0];
    return seg ? `${host}/${seg.toLowerCase()}` : null;
  }
  return COMPANY_JOB_HOST_RE.test(host) ? host : null;
}

// ---------- AI ----------

interface AiChoice {
  pageIsAdvert: boolean;
  adverts: number[];
  next: number[];
  done: boolean;
  note: string;
}

const CHOICE_FORMAT: JsonFormat = {
  name: 'website_step',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['pageIsAdvert', 'adverts', 'next', 'done', 'note'],
    properties: {
      pageIsAdvert: { type: 'boolean' },
      adverts: { type: 'array', items: { type: 'integer' } },
      next: { type: 'array', items: { type: 'integer' } },
      done: { type: 'boolean' },
      note: { type: 'string' },
    },
  },
};

export function parseChoice(output: string): AiChoice {
  const d = (extractJson(output) ?? {}) as Partial<Record<keyof AiChoice, unknown>>;
  const nums = (v: unknown): number[] => (Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n)) : []);
  return {
    pageIsAdvert: d.pageIsAdvert === true,
    adverts: nums(d.adverts),
    next: nums(d.next),
    done: d.done === true,
    note: typeof d.note === 'string' ? d.note : '',
  };
}

// ---------- one company ----------

/** Opens a page; retries once when another navigation (a redirect, an error page) interrupted it. */
async function open(page: Page, url: string): Promise<number> {
  try {
    return await navigate(page, url);
  } catch (err) {
    if (!/interrupted by another navigation|ERR_ABORTED/i.test(errText(err))) throw err;
    // The browser itself moved on (redirect, http → https upgrade): wait for the page it is loading and use that.
    const arrived = await page
      .waitForURL((u) => /^https?:$/.test(u.protocol), { timeout: 60_000, waitUntil: 'domcontentloaded' })
      .then(() => true, () => false);
    if (arrived) return 0;
    return await navigate(page, url);
  }
}

interface Found {
  url: string;
  title: string;
}

async function searchCompany(ctx: WorkflowContext, company: SourceCompany, values: EntryValues) {
  const web = ctx.settings.webSearch;
  const removed = removalMatcher(web.removalWords);
  const domain = company.domain.toLowerCase().replace(/^www\./, '');
  const domains = new Set([domain]);
  const onSite = (host: string): boolean => [...domains].some((d) => onDomain(host, d));
  const platformScopes = new Set<string>();
  const opened = new Set<string>();
  const found = new Map<string, Found>();
  /** Links the AI ranked but that were not opened yet, best first. */
  let backlog: PageLink[] = [];
  const failed: string[] = [];
  let failedCount = 0;
  const fail = (line: string): void => {
    failedCount++;
    if (failed.length < MAX_FAILED_LINES) failed.push(line);
  };
  let searchUsed = false;
  let read = 0;
  let aiCalls = 0;
  const visitedLines: string[] = [];

  /** Keeps a link only if it is the company's own (site or job platform area), not a file, noise or already opened. */
  const keep = (raw: string, base: string, fromSite: boolean): URL | null => {
    const u = normaliseUrl(raw, base);
    if (!u || FILE_RE.test(u.pathname) || removed(u) || opened.has(dedupeKey(u))) return null;
    if (onSite(u.hostname)) return u;
    const scope = jobPlatformScope(u);
    if (!scope) return null;
    if (platformScopes.has(scope)) return u;
    if (!fromSite) return null;
    platformScopes.add(scope);
    return u;
  };

  const page: Page = await ctx.page();
  let next: PageLink | undefined = { url: `https://${domain}`, text: 'Home page' };
  let triedHttp = false;

  for (let step = 1; next && step <= web.maxSteps && !ctx.signal.aborted; step++) {
    if (!(await ctx.checkpoint())) break;
    const current: PageLink = next;
    next = undefined;
    opened.add(dedupeKey(new URL(current.url)));

    // Open the page.
    try {
      const status = await open(page, current.url);
      if (status >= 400) throw new Error(`HTTP ${status}`);
      await settle(page, ctx.signal);
    } catch (err) {
      if (ctx.signal.aborted) break;
      fail(`${current.url} — ${errText(err).split('\n')[0]}`);
      // A failed load leaves the browser's error page loading; clear the tab so the next page opens cleanly.
      await page.goto('about:blank', { timeout: 10_000 }).catch(() => undefined);
      if (!read && !triedHttp) {
        triedHttp = true;
        next = { url: `http://${domain}`, text: 'Home page (http)' };
      } else next = backlog.shift();
      continue;
    }
    let pageUrl = page.url() || current.url;
    // The home page moved to another domain (company.co.uk → company.com): that domain is the company's site too.
    if (!read) {
      const host = new URL(pageUrl).hostname.toLowerCase().replace(/^www\./, '');
      if (!onSite(host) && !jobPlatformScope(new URL(pageUrl))) domains.add(host);
    }
    read++;
    opened.add(dedupeKey(new URL(pageUrl)));

    // The website's own job search field.
    let searched = '';
    if (web.useSearchField && !searchUsed) {
      try {
        const careersPage = JOB_URL_RE.test(new URL(pageUrl).pathname) || !!jobPlatformScope(new URL(pageUrl));
        const typed = await useJobSearchField(page, ctx.signal, { jobTitle: values.JOB_TITLE ?? '', location: values.LOCATION === 'any' ? '' : (values.LOCATION ?? '') }, {
          job: web.searchFieldWords,
          location: web.locationFieldWords,
          careersPage,
        });
        if (typed) {
          searchUsed = true;
          searched = typed;
          pageUrl = page.url() || pageUrl;
          opened.add(dedupeKey(new URL(pageUrl)));
          await ctx.log.add('search', `Job search field used: ${company.name}`, `${typed}\n${pageUrl}`);
        }
      } catch (err) {
        if (ctx.signal.aborted) break;
        await ctx.log.add('search', `Job search field could not be used: ${company.name}`, `${pageUrl}\n${errText(err)}`);
      }
    }

    // Links, noise removed.
    const fromSite = onSite(new URL(pageUrl).hostname);
    const { links: raw } = await linksOfOpenPage(page, ctx.signal, { allHosts: true, maxPages: web.listPages });
    const seen = new Set<string>();
    const links: PageLink[] = [];
    for (const l of raw) {
      const u = keep(l.url, pageUrl, fromSite);
      if (!u) continue;
      const key = dedupeKey(u);
      if (seen.has(key)) continue;
      seen.add(key);
      links.push({ url: u.href, text: l.text });
      if (links.length >= web.maxLinks) break;
    }
    const summary = await pageSummary(page, PAGE_TEXT_CHARS);
    visitedLines.push(`${pageUrl}${summary.title ? ` (${summary.title})` : ''}`);

    // Ask the AI.
    const prompt = fillTemplate(web.navigate.prompt, {
      ...values,
      COMPANY: company.name,
      PAGE_URL: pageUrl + (searched ? ` (results of the site's job search: ${searched})` : ''),
      PAGE_TITLE: summary.title || '—',
      PAGE_TEXT: summary.text || '—',
      VISITED: visitedLines.join('\n'),
      LINKS: links.map((l, i) => `${i + 1}. ${l.text || '(no text)'} — ${l.url}`).join('\n') || '(no links)',
    });
    let choice: AiChoice;
    try {
      aiCalls++;
      const res = await ctx.ai(prompt, { format: CHOICE_FORMAT, ...stepAi(web.navigate) });
      choice = parseChoice(res.output);
      const pick = (n: number[]): PageLink[] => n.map((i) => links[i - 1]).filter((l): l is PageLink => !!l);
      const adverts = pick(choice.adverts);
      const chosen = pick(choice.next).filter((l) => !opened.has(dedupeKey(new URL(l.url))));
      if (choice.pageIsAdvert) found.set(dedupeKey(new URL(pageUrl)), { url: pageUrl, title: summary.title });
      for (const a of adverts) found.set(dedupeKey(new URL(a.url)), { url: a.url, title: a.text });
      // Best new choices first, then older fallbacks (no repeats).
      const chosenKeys = new Set(chosen.map((l) => dedupeKey(new URL(l.url))));
      backlog = [...chosen, ...backlog.filter((l) => !chosenKeys.has(dedupeKey(new URL(l.url))))];
      await ctx.log.add(
        'ai',
        `Website step ${step}: ${company.name} — ${adverts.length + (choice.pageIsAdvert ? 1 : 0)} adverts, ${chosen.length} links to open${choice.done ? ', done' : ''}`,
        [
          `Page: ${pageUrl}`,
          `${links.length} links sent to the AI (${aiLabel(res)})`,
          choice.note && `AI: ${choice.note}`,
          ...adverts.map((a) => `Advert: ${a.text} — ${a.url}`),
          ...chosen.map((l, i) => `${i ? 'Then' : 'Next'}: ${l.text} — ${l.url}`),
        ]
          .filter(Boolean)
          .join('\n'),
      );
    } catch (err) {
      if (ctx.signal.aborted) break;
      await ctx.log.add('error', `AI could not choose a link: ${company.name}`, `${pageUrl}\n${errText(err)}`);
      next = backlog.shift();
      continue;
    }
    if (choice.done) break;
    while (backlog.length) {
      const l = backlog.shift()!;
      if (!opened.has(dedupeKey(new URL(l.url)))) {
        next = l;
        break;
      }
    }
  }
  return { jobs: [...found.values()], read, aiCalls, failed, failedCount, domains: [...domains], platforms: [...platformScopes], searchUsed };
}

/** Searches every company's website, one after another. Returns the results so far if the run is stopped. */
export async function searchCompanySites(ctx: WorkflowContext, companies: SourceCompany[], values: EntryValues, onScanError?: ScanErrorHandler): Promise<CompanySearchResult[]> {
  const web = ctx.settings.webSearch;
  await ctx.log.add(
    'system',
    'Website search (AI picks the links)',
    [
      `Most pages per website: ${web.maxSteps}; most links per page sent to the AI: ${web.maxLinks}; "Next" / "Load more" pages read: ${web.listPages}`,
      `Job search field: ${web.useSearchField ? 'used when found' : 'not used'}`,
      `Links removed when they contain: ${web.removalWords.join(', ') || 'nothing'}`,
    ].join('\n'),
  );
  const results: CompanySearchResult[] = [];
  for (const [i, company] of companies.entries()) {
    if (!(await ctx.checkpoint())) break;
    const task = await ctx.log.task('search', `Website search ${i + 1}/${companies.length}: ${company.name}`, company.domain);
    try {
      const r = await searchCompany(ctx, company, values);
      if (ctx.signal.aborted) break;
      const summary = [
        `${r.read} pages opened, ${r.aiCalls} AI calls${r.searchUsed ? ', job search field used' : ''}`,
        r.domains.length > 1 ? `Company domains: ${r.domains.join(', ')}` : '',
        r.platforms.length ? `Job platforms: ${r.platforms.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      await task.end('done', { details: `${company.domain}\n${summary}` });
      if (r.failedCount)
        await ctx.log.add('error', `${r.failedCount} pages could not be opened — ${company.name}`, r.failed.join('\n') + (r.failedCount > r.failed.length ? `\n… and ${r.failedCount - r.failed.length} more` : ''));
      if (!r.jobs.length) {
        if (!r.read) onScanError?.(company, `Website could not be opened: ${r.failed[0] ?? 'no page loaded'}`);
        await ctx.log.add('data', `No matching job adverts found: ${company.name}`, summary);
        continue;
      }
      await ctx.log.add('data', `${r.jobs.length} job adverts found: ${company.name}`, r.jobs.map((j) => `${j.title || '(no title)'}\n${j.url}`).join('\n'));
      results.push({ company, pagesRead: r.read, jobs: r.jobs.map((j) => ({ url: j.url, company: company.name, title: j.title, location: '' })) });
    } catch (err) {
      if (ctx.signal.aborted) break;
      await task.end('failed', { details: `${company.domain}\n${errText(err)}` });
      onScanError?.(company, `Website search failed: ${errText(err)}`);
    }
  }
  return results;
}
