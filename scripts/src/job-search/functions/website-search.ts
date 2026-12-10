// Web search branch, after the AI gave the companies (name + domain): finds each company's job adverts by browsing its
// website like a person, guided by the AI. One company after another, in the run's Browser tab.
// For each company:
// 1. The browser opens the home page (plain http if https fails). If it redirects to another domain, that domain is
//    the company's site too.
// 2. Job search field: if the page has one (Settings: words that mark a job search field / a location field), the
//    script types the job title (and the location) and presses Enter; the results page is read next. Once per website.
// 3. The whole page (after JavaScript ran) is turned into clean text: headings, text, images' descriptions, form fields,
//    and every link and button numbered — no code or markup. Job pages embedded in frames are added. Links to other
//    websites, files and removal words are shown as plain text (not clickable); links to the company's own area on a
//    job platform (Greenhouse, Lever, Workday…) stay clickable. Cut at Settings: most characters per page.
// 4. The AI answers which links are matching job adverts and which links / buttons to click next, best first. A link
//    is opened by its address; a button ("Load more", a filter, a tab) is clicked in the page. Links it ranked but did
//    not open are kept as fallbacks (when a page fails or leads nowhere).
// 5. Until the AI says it is done, nothing is left to click, or Settings: most pages per website is reached.
import type { Page } from 'playwright-core';
import type { JobAdvert, SourceCompany, WorkflowContext } from '../../pipeline/types';
import type { JsonFormat } from '../../shared/ai';
import { fillTemplate } from '../../shared/template';
import { isPageTimeout, PAGE_LOAD_MS, recoverPage, withTimeout } from '../../shared/page-timeouts';
import { clickElement, navigate, readCleanPage, settle, useJobSearchField, type CleanPage, type PageElement } from './browser-page';
import type { EntryValues } from './entry-data';
import { BANNED_HOST, CAREERS_HOST_RE, FILE_RE, JOB_URL_RE, aiLabel, decodeEntities, errText, extractJson, stepAi } from './page-utils';

export interface CompanySearchResult {
  company: SourceCompany;
  jobs: JobAdvert[];
  pagesRead: number;
}

/** Called for a company whose website could not be read. */
export type ScanErrorHandler = (company: SourceCompany, reason: string) => void;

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

/** A careers / jobs site host (not a job board, social or search site). */
export const isCareersHost = (host: string): boolean => {
  const h = host.toLowerCase().replace(/^www\./, '');
  return CAREERS_HOST_RE.test(h) && !BANNED_HOST.test(h);
};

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
    const arrived = await withTimeout(
      page.waitForURL((u) => /^https?:$/.test(u.protocol), { timeout: PAGE_LOAD_MS, waitUntil: 'domcontentloaded' }),
      PAGE_LOAD_MS + 1_000,
      'Wait for the redirect',
    ).then(() => true, () => false);
    if (arrived) return 0;
    return await navigate(page, url);
  }
}

interface Found {
  url: string;
  title: string;
}

/** What the browser does next: open an address, or click a button of the page open now. */
type Action = { open: string; text: string } | { click: number; text: string };

/** The cleaned page with ⟦id⟧ markers written out: "[id] text → address" when clickable, the bare text when not. */
export function renderPage(page: Pick<CleanPage, 'text' | 'elements'>, clickable: (e: PageElement) => 'yes' | 'opened' | 'no', pageUrl: string): string {
  const byId = new Map(page.elements.map((e) => [e.id, e]));
  let base: URL | null = null;
  try {
    base = new URL(pageUrl);
  } catch {
    /* no base */
  }
  const short = (href: string): string => {
    try {
      const u = new URL(href);
      return base && u.host === base.host ? `${u.pathname}${u.search}` : href;
    } catch {
      return href;
    }
  };
  return page.text.replace(/\u27E6(\d+)\u27E7/g, (_m, n: string) => {
    const e = byId.get(Number(n));
    if (!e) return '';
    const state = clickable(e);
    if (state === 'no') return e.text;
    return `[${e.id}] ${e.text || '(no text)'}${e.href ? ` → ${short(e.href)}` : ''}${state === 'opened' ? ' (already opened)' : ''}`;
  });
}

const GENERIC_LINK_TEXT = /^(read more|more|view|view job|view role|view details|details|see more|learn more|apply|apply now|find out more|more info|open|\(no text\)|→|›|»)?$/i;

/** Title for an advert link: its text, or the nearest heading above it when the text is generic ("Read more"). */
export function advertTitle(pageText: string, e: { id: number; text: string }): string {
  if (!GENERIC_LINK_TEXT.test(e.text.trim())) return e.text;
  const at = pageText.indexOf(`\u27E6${e.id}\u27E7`);
  const before = at >= 0 ? pageText.slice(0, at).split('\n') : [];
  for (let i = before.length - 1; i >= 0; i--) {
    const m = /^#+\s+(.+)$/.exec(before[i]!.trim());
    if (m?.[1]) return m[1].replace(/\u27E6\d+\u27E7/g, '').trim() || e.text;
  }
  return e.text;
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
  let backlog: { open: string; text: string }[] = [];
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
  const key = (url: string): string => {
    try {
      return dedupeKey(new URL(url));
    } catch {
      return url;
    }
  };

  /** A link the script may open: the company's own site or its job platform area, not a file or removal word. */
  const allowed = (href: string, fromSite: boolean): URL | null => {
    const u = normaliseUrl(href, href);
    if (!u || FILE_RE.test(u.pathname) || removed(u)) return null;
    if (onSite(u.hostname)) return u;
    const scope = jobPlatformScope(u);
    if (scope) return platformScopes.has(scope) || fromSite ? u : null;
    // The company's careers site on another domain (search.jobs.barclays, careers.company.com, company.jobs).
    if (fromSite && isCareersHost(u.hostname)) return u;
    return null;
  };
  const nextFromBacklog = (): Action | undefined => {
    while (backlog.length) {
      const l = backlog.shift()!;
      if (!opened.has(key(l.open))) return l;
    }
    return undefined;
  };

  let page: Page = await ctx.page();
  // Start at the careers site when the AI gave one (its host is the company's too); else at the home page.
  const careersStart = company.careersUrl ? normaliseUrl(company.careersUrl, `https://${domain}`) : null;
  if (careersStart && !onSite(careersStart.hostname) && !jobPlatformScope(careersStart)) domains.add(careersStart.hostname.replace(/^www\./, ''));
  let triedHome = !careersStart;
  let action: Action | undefined = careersStart ? { open: careersStart.href, text: 'Careers site' } : { open: `https://${domain}`, text: 'Home page' };
  /** The page stopped responding: clear it (or open a fresh tab) so the next page starts clean. */
  const recover = async (): Promise<void> => {
    current = null;
    if (await recoverPage(page)) page = await ctx.page();
  };
  let current: CleanPage | null = null;
  let triedHttp = false;

  for (let step = 1; action && step <= web.maxSteps && !ctx.signal.aborted; step++) {
    if (!(await ctx.checkpoint())) break;
    const todo: Action = action;
    action = undefined;

    // Open the address, or click the button on the page open now.
    try {
      if ('open' in todo) {
        opened.add(key(todo.open));
        const status = await open(page, todo.open);
        if (status >= 400) throw new Error(`HTTP ${status}`);
        await settle(page, ctx.signal);
      } else {
        const frame = current?.frameOf.get(todo.click);
        if (!frame) throw new Error('the button is no longer on the page');
        await clickElement(frame, todo.click, ctx.signal, page);
      }
    } catch (err) {
      if (ctx.signal.aborted) break;
      fail(`${'open' in todo ? todo.open : `button "${todo.text}" on ${page.url()}`} — ${errText(err).split('\n')[0]}`);
      if (isPageTimeout(err)) await recover();
      else if ('open' in todo) {
        // A failed load leaves the browser's error page loading; clear the tab so the next page opens cleanly.
        await recoverPage(page).then(async (closed) => {
          if (closed) page = await ctx.page();
        });
      }
      if ('open' in todo) {
        if (!read && !triedHome) {
          // The careers site from the AI did not open: start from the home page instead.
          triedHome = true;
          action = { open: `https://${domain}`, text: 'Home page' };
          continue;
        }
        if (!read && !triedHttp) {
          triedHttp = true;
          action = { open: `http://${domain}`, text: 'Home page (http)' };
          continue;
        }
      }
      action = nextFromBacklog();
      continue;
    }
    let pageUrl = page.url() || ('open' in todo ? todo.open : '');
    // The home page moved to another domain (company.co.uk → company.com): that domain is the company's site too.
    if (!read) {
      const host = new URL(pageUrl).hostname.toLowerCase().replace(/^www\./, '');
      if (!onSite(host) && !jobPlatformScope(new URL(pageUrl))) domains.add(host);
    }
    read++;
    opened.add(key(pageUrl));
    // Arrived on the company's careers site on another domain: its links are the company's too.
    {
      const u = new URL(pageUrl);
      if (!onSite(u.hostname) && !jobPlatformScope(u) && isCareersHost(u.hostname)) domains.add(u.hostname.toLowerCase().replace(/^www\./, ''));
    }
    const fromSite = onSite(new URL(pageUrl).hostname);
    if (!fromSite) {
      const scope = jobPlatformScope(new URL(pageUrl));
      if (scope) platformScopes.add(scope);
    }

    // The website's own job search field.
    let searched = '';
    // Only on a careers / jobs page: never a shop's or a bank's own site search.
    const careersPage = JOB_URL_RE.test(new URL(pageUrl).pathname) || isCareersHost(new URL(pageUrl).hostname) || !!jobPlatformScope(new URL(pageUrl));
    if (web.useSearchField && !searchUsed && careersPage) {
      try {
        const typed = await useJobSearchField(page, ctx.signal, { jobTitle: values.JOB_TITLE ?? '', location: values.LOCATION === 'any' ? '' : (values.LOCATION ?? '') }, {
          job: web.searchFieldWords,
          location: web.locationFieldWords,
          careersPage,
        });
        if (typed) {
          searchUsed = true;
          searched = typed;
          pageUrl = page.url() || pageUrl;
          opened.add(key(pageUrl));
          await ctx.log.add('search', `Job search field used: ${company.name}`, `${typed}\n${pageUrl}`);
        }
      } catch (err) {
        if (ctx.signal.aborted) break;
        await ctx.log.add('search', `Job search field could not be used: ${company.name}`, `${pageUrl}\n${errText(err)}`);
      }
    }

    // The whole page as clean text, links and buttons numbered. A page that does not answer is given up: next page.
    try {
      current = await readCleanPage(page, web.maxPageChars, (url) => {
        try {
          const u = new URL(url);
          return onSite(u.hostname) || !!jobPlatformScope(u);
        } catch {
          return false;
        }
      });
    } catch (err) {
      if (ctx.signal.aborted) break;
      fail(`${pageUrl} — ${errText(err).split('\n')[0]}`);
      await recover();
      action = nextFromBacklog();
      continue;
    }
    const clickable = (e: PageElement): 'yes' | 'opened' | 'no' => {
      if (!e.href) return 'yes';
      const u = allowed(e.href, fromSite);
      if (!u) return /^(javascript:|#)/i.test(e.href) || key(e.href) === key(pageUrl) ? 'yes' : 'no';
      return opened.has(dedupeKey(u)) ? 'opened' : 'yes';
    };
    const pageText = renderPage(current, clickable, pageUrl) + (current.truncated ? '\n[… the page is longer and was cut here]' : '');
    visitedLines.push(`${pageUrl}${current.title ? ` (${current.title})` : ''}`);

    // Ask the AI.
    const prompt = fillTemplate(web.navigate.prompt, {
      ...values,
      COMPANY: company.name,
      VISITED: visitedLines.join('\n'),
      PAGE_URL: pageUrl + (searched ? ` (results of the site's job search: ${searched})` : ''),
      PAGE_TITLE: current.title || '—',
      PAGE: pageText || '(empty page)',
    });
    let choice: AiChoice;
    try {
      aiCalls++;
      const res = await ctx.ai(prompt, { format: CHOICE_FORMAT, ...stepAi(web.navigate) });
      choice = parseChoice(res.output);
      const byId = new Map(current.elements.map((e) => [e.id, e]));
      const pick = (n: number[]): PageElement[] => n.map((i) => byId.get(i)).filter((e): e is PageElement => !!e && clickable(e) !== 'no');
      const adverts = pick(choice.adverts).filter((e) => e.href && clickable(e) !== 'no');
      const chosen = pick(choice.next).filter((e) => clickable(e) === 'yes');
      if (choice.pageIsAdvert) found.set(key(pageUrl), { url: pageUrl, title: current.title });
      for (const a of adverts) {
        const u = normaliseUrl(a.href, pageUrl);
        if (u) found.set(dedupeKey(u), { url: u.href, title: advertTitle(current.text, a) });
      }
      // Links go to the backlog (best new first); a button can only be clicked now, on this page.
      const links = chosen.filter((e) => e.href && !/^(javascript:|#)/i.test(e.href)).map((e) => ({ open: e.href, text: e.text }));
      const linkKeys = new Set(links.map((l) => key(l.open)));
      backlog = [...links, ...backlog.filter((l) => !linkKeys.has(key(l.open)))];
      const best = chosen[0];
      if (best && !(best.href && !/^(javascript:|#)/i.test(best.href))) action = { click: best.id, text: best.text };
      await ctx.log.add(
        'ai',
        `Website step ${step}: ${company.name} — ${adverts.length + (choice.pageIsAdvert ? 1 : 0)} adverts, ${chosen.length} to click${choice.done ? ', done' : ''}`,
        [
          `Page: ${pageUrl}${current.title ? ` (${current.title})` : ''}`,
          `${pageText.length} characters, ${current.elements.length} links and buttons sent to the AI${current.truncated ? ' (page cut)' : ''} (${aiLabel(res)})`,
          choice.note && `AI: ${choice.note}`,
          ...adverts.map((a) => `Advert: ${a.text} — ${a.href}`),
          ...chosen.map((e, i) => `${i ? 'Then' : 'Next'}: ${e.text || '(no text)'}${e.href ? ` — ${e.href}` : ' (button)'}`),
        ]
          .filter(Boolean)
          .join('\n'),
      );
    } catch (err) {
      if (ctx.signal.aborted) break;
      await ctx.log.add('error', `AI could not choose a link: ${company.name}`, `${pageUrl}\n${errText(err)}`);
      action = nextFromBacklog();
      continue;
    }
    if (choice.done) break;
    action ??= nextFromBacklog();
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
      `Most pages per website: ${web.maxSteps}; most characters per page sent to the AI: ${web.maxPageChars}`,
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
