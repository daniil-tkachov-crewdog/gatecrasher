// Gets every link on a company's career page and up to 3 levels deeper. Each page is read with a plain GET of the HTML
// first; if that fails or finds (almost) nothing because the page is built by JavaScript, it is loaded in headless
// Chromium (one page at a time across the server) and the rendered links are read. Pages are followed only on the career page's host, the company domain and
// hosts the career page links to with a job-looking path (the company's own job system); junk pages are not followed.
// Ported from Job Spammer core/database/careerScraper.ts (Electron window → Playwright).
import { getBrowser, withBrowserSlot } from '../../shared/browser';
import { newChromeContext } from '../../shared/browser-identity';
import { PAGE_CALL_MS, PAGE_LOAD_MS, PAGE_READ_MS, withTimeout } from '../../shared/page-timeouts';
import { safeFetch } from '../../shared/net-guard';
import { readCapped } from './page-utils';
import type { CrawlResult } from '../types';

const FETCH_TIMEOUT_MS = 20_000;
const BROWSER_TIMEOUT_MS = PAGE_LOAD_MS;
const RENDER_WAIT_MS = 2_000;
/** Fewer links than this from the plain HTML = probably a JavaScript page, so the browser is used. */
const MIN_LINKS = 3;
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const ASSET_RE = /\.(pdf|png|jpe?g|gif|svg|webp|ico|css|js|woff2?|ttf|eot|zip|mp4|mp3)(\?|$)/i;

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&#x2F;/gi, '/').replace(/&#47;/g, '/').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/** Absolute http(s) links, without #fragments, assets or the page itself; no duplicates. */
export function cleanLinks(hrefs: string[], base: string): string[] {
  const page = new URL(base);
  page.hash = '';
  const out = new Set<string>();
  for (const h of hrefs) {
    try {
      const u = new URL(decode(h.trim()), base);
      if (!/^https?:$/.test(u.protocol)) continue;
      u.hash = '';
      const s = u.toString();
      if (s === page.toString() || ASSET_RE.test(u.pathname)) continue;
      out.add(s);
    } catch {
      /* not a valid URL */
    }
  }
  return [...out];
}

/** Every href of <a> tags in raw HTML. */
export function hrefsInHtml(html: string): string[] {
  const hrefs: string[] = [];
  const re = /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  for (let m; (m = re.exec(html)); ) hrefs.push(m[1] ?? m[2] ?? m[3] ?? '');
  return hrefs;
}

/** Thrown when a link is a file (vCard, PDF, JSON…), not a web page: never opened in the browser. */
class NotAPageError extends Error {}

async function viaGet(url: string): Promise<string[]> {
  const res = await safeFetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = res.headers.get('content-type') ?? '';
  const disposition = res.headers.get('content-disposition') ?? '';
  if ((type && !/html/i.test(type)) || /attachment/i.test(disposition)) {
    void res.body?.cancel();
    throw new NotAPageError(`not a web page (${type || 'download'})`);
  }
  return cleanLinks(hrefsInHtml(await readCapped(res)), res.url || url);
}

/** One browser page at a time across the server (crawls of several entries share it). */
const viaBrowser = (url: string): Promise<string[]> => withBrowserSlot(() => renderLinks(url));

async function renderLinks(url: string): Promise<string[]> {
  const ctx = await newChromeContext(await getBrowser(), { acceptDownloads: false });
  try {
    const page = await ctx.newPage();
    page.on('popup', (p) => void p.close());
    await page.route('**/*', (route) => (['media', 'font', 'image'].includes(route.request().resourceType()) ? route.abort() : route.fallback()));
    await withTimeout(page.goto(url, { timeout: BROWSER_TIMEOUT_MS, waitUntil: 'domcontentloaded' }), BROWSER_TIMEOUT_MS + 1_000, `Open ${url}`);
    await page.waitForTimeout(RENDER_WAIT_MS);
    const hrefs = (await withTimeout(page.evaluate('Array.from(document.links, (a) => a.href)'), PAGE_READ_MS, 'Read the page')) as string[];
    return cleanLinks(hrefs, page.url() || url);
  } finally {
    await withTimeout(ctx.close(), PAGE_CALL_MS, 'Close the page').catch(() => undefined);
  }
}

/** Links found on one page (GET, browser if needed). Throws only if both methods fail. */
async function pageLinks(url: string, allowBrowser: boolean): Promise<{ links: string[]; browser: boolean }> {
  let links: string[] = [];
  let getError: unknown = null;
  try {
    links = await viaGet(url);
  } catch (err) {
    if (err instanceof NotAPageError) return { links: [], browser: false };
    getError = err;
  }
  if (links.length >= MIN_LINKS || !allowBrowser) {
    if (!links.length && getError) throw getError;
    return { links, browser: false };
  }
  try {
    const rendered = await viaBrowser(url);
    return rendered.length >= links.length ? { links: rendered, browser: true } : { links, browser: false };
  } catch (err) {
    if (links.length) return { links, browser: false };
    throw getError ?? err;
  }
}

/** Levels followed below the career page. */
const MAX_DEPTH = 3;
/** Safety caps per career page. */
const MAX_PAGES = 300;
const MAX_BROWSER_PAGES = 10;
/** Time limit per career page: crawling stops and the links found so far are kept. */
const MAX_SCRAPE_MS = 3 * 60_000;
const CRAWL_CONCURRENCY = 6;
const JUNK_RE =
  /(\/api\/|vcard|\.vcf|download|terms|privacy|cookie|legal|polic|accessibility|login|log-in|signin|sign-in|register|signup|sign-up|blog|news|press|investor|modern-slavery|contact|about)/i;
const JOB_PATH_RE = /(job|career|vacanc|position|opening|role|recruit|hiring|opportunit|apply)/i;
const SOCIAL_RE = /(^|\.)(facebook|instagram|twitter|x|youtube|tiktok|linkedin|pinterest|threads|reddit|medium|github)\.(com|net)$/i;

const hostOf = (url: string): string => new URL(url).hostname.toLowerCase().replace(/^www\./, '');
const onDomain = (host: string, domain: string): boolean => !!domain && (host === domain || host.endsWith(`.${domain}`));

/** Removes the "#…" part, a trailing "/" and "www.", so the same page is kept once. */
export function dedupeKey(url: string): string {
  const u = new URL(url);
  u.hash = '';
  u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
  return u.toString().replace(/\/(\?|$)/, '$1');
}

/** Every link on the career page and up to 3 levels deeper, without duplicates. Throws only if the career page itself fails. */
export async function crawlCareersPage(url: string, domain = ''): Promise<CrawlResult> {
  const found = new Map<string, string>();
  const visited = new Set<string>();
  const add = (links: string[]): string[] => {
    const fresh: string[] = [];
    for (const l of links) {
      const k = dedupeKey(l);
      if (found.has(k)) continue;
      found.set(k, l);
      fresh.push(l);
    }
    return fresh;
  };

  const deadline = Date.now() + MAX_SCRAPE_MS;
  let timedOut = false;
  const company = domain.toLowerCase().replace(/^www\./, '');
  const startHost = hostOf(url);
  visited.add(dedupeKey(url));
  const first = await pageLinks(url, true);
  let browserPages = first.browser ? 1 : 0;
  let failedPages = 0;
  const top = add(first.links);
  // Hosts the career page links to with a job-looking path (the company's job system) may be followed; social networks never.
  const allowed = new Set([startHost, ...top.filter((l) => JOB_PATH_RE.test(new URL(l).pathname) && !SOCIAL_RE.test(hostOf(l))).map(hostOf)]);
  const followable = (l: string): boolean => {
    const h = hostOf(l);
    return (allowed.has(h) || onDomain(h, company) || onDomain(h, startHost)) && !JUNK_RE.test(new URL(l).pathname) && !visited.has(dedupeKey(l));
  };

  let frontier = top.filter(followable);
  for (let depth = 1; depth <= MAX_DEPTH && frontier.length && visited.size < MAX_PAGES && !timedOut; depth++) {
    const level = frontier.slice(0, MAX_PAGES - visited.size);
    level.forEach((l) => visited.add(dedupeKey(l)));
    const next: string[] = [];
    let i = 0;
    const worker = async (): Promise<void> => {
      while (i < level.length) {
        if (Date.now() > deadline) {
          timedOut = true;
          return;
        }
        const page = level[i++]!;
        try {
          const r = await pageLinks(page, browserPages < MAX_BROWSER_PAGES);
          if (r.browser) browserPages++;
          next.push(...add(r.links));
        } catch {
          failedPages++;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CRAWL_CONCURRENCY, level.length) }, worker));
    frontier = next.filter(followable);
  }

  return { links: [...found.values()], pages: visited.size, browserPages, failedPages, timedOut };
}
