// The run's headless browser tab (Playwright): open a page, wait until its link list stops changing, collect links,
// follow "Next" / "Load more", read the text. Ported from Job Spammer steps/webSearch.ts (Electron webview → Playwright).
import type { Page } from 'playwright-core';

export interface PageLink {
  url: string;
  text: string;
}

/** Page load can take as long as it needs, up to this. */
const LOAD_TIMEOUT_MS = 120_000;
const SETTLE_MAX_MS = 60_000;
const SETTLE_POLL_MS = 500;
const SETTLE_STABLE_POLLS = 4;
const MAX_PAGES = 25;

// Runs in the page: every link as { url, text }, junk removed, de-duplicated (longest text kept).
// `allHosts` = keep links on social / job-listing hosts too (job board result pages).
const collectLinksJs = (allHosts: boolean): string => `((allHosts) => {
  const JUNK_HOST = /(^|\\.)(facebook|twitter|x|instagram|linkedin|youtube|tiktok|pinterest|glassdoor|threads|whatsapp)\\.com$/i
  const JUNK_PATH = /(privacy|cookie|terms|legal|accessibility|sitemap|modern-slavery|login|log-in|signin|sign-in|register|signup|sign-up)/i
  const out = new Map()
  for (const a of document.querySelectorAll('a[href]')) {
    let u
    try { u = new URL(a.href, location.href) } catch { continue }
    if (!/^https?:$/.test(u.protocol) || (!allHosts && JUNK_HOST.test(u.hostname)) || JUNK_PATH.test(u.pathname)) continue
    u.hash = ''
    const url = u.href
    if (url === location.href.split('#')[0]) continue
    const text = (a.innerText || a.textContent || a.getAttribute('aria-label') || a.title || '').replace(/\\s+/g, ' ').trim().slice(0, 150)
    const prev = out.get(url)
    if (prev === undefined || text.length > prev.length) out.set(url, text)
  }
  return [...out].map(([url, text]) => ({ url, text }))
})(${allHosts})`;

const LINK_COUNT_JS = `document.readyState + ':' + document.querySelectorAll('a[href]').length`;

// Runs in the page: clicks a "Next page" / "Load more" control if one exists. Returns true if clicked.
const CLICK_NEXT_JS = `(() => {
  const RE = /^(next|next page|next ›|next »|›|»|>|load more|load more jobs|show more|show more jobs|more jobs|view more|view more jobs|see more|see more jobs)$/i
  const off = (el) => el.disabled || el.getAttribute('aria-disabled') === 'true' || /\\bdisabled\\b/i.test(el.className || '')
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 }
  const els = [...document.querySelectorAll('a, button, [role="button"]')]
  const label = (el) => (el.innerText || el.textContent || el.getAttribute('aria-label') || el.title || '').replace(/\\s+/g, ' ').trim()
  const el =
    els.find((e) => e.getAttribute('rel') === 'next' && !off(e) && visible(e)) ||
    els.find((e) => RE.test(label(e)) && !off(e) && visible(e)) ||
    els.find((e) => /^next( page)?$/i.test(e.getAttribute('aria-label') || '') && !off(e) && visible(e))
  if (!el) return false
  el.scrollIntoView({ block: 'center' })
  el.click()
  return true
})()`;

// Reads the job advert text: JobPosting data if the page has it, else the biggest main/article block, else the body.
const READ_DESCRIPTION_JS = `(() => {
  const clean = (s) => String(s || '').replace(/[ \\t]+/g, ' ').replace(/\\n\\s*\\n+/g, '\\n\\n').trim()
  const parts = []
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const walk = (d) => {
        if (!d || typeof d !== 'object') return
        if (Array.isArray(d)) return d.forEach(walk)
        if (String(d['@type']).includes('JobPosting') && d.description) {
          const div = document.createElement('div'); div.innerHTML = d.description
          parts.push(clean([d.title, div.innerText || div.textContent].filter(Boolean).join('\\n\\n')))
        }
        if (d['@graph']) walk(d['@graph'])
      }
      walk(JSON.parse(s.textContent))
    } catch {}
  }
  const blocks = [...document.querySelectorAll('main, article, [role=main]')].map((e) => clean(e.innerText))
  const best = blocks.sort((a, b) => b.length - a.length)[0] || ''
  const body = clean(document.body ? document.body.innerText : '')
  const page = best.length >= 500 ? best : body
  const posting = parts.sort((a, b) => b.length - a.length)[0] || ''
  return posting.length >= 500 ? posting : page.length > posting.length ? page : posting
})()`;

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
  });

const run = <T>(page: Page, js: string): Promise<T> => page.evaluate(js) as Promise<T>;

/** Opens a URL. Returns the HTTP status (0 if unknown). */
export async function navigate(page: Page, url: string, timeoutMs = LOAD_TIMEOUT_MS): Promise<number> {
  const res = await page.goto(url, { timeout: timeoutMs, waitUntil: 'domcontentloaded' });
  return res?.status() ?? 0;
}

/** Waits until the page has loaded and its link count stopped changing. Survives in-page navigations. */
export async function settle(page: Page, signal: AbortSignal): Promise<void> {
  const end = Date.now() + SETTLE_MAX_MS;
  let last = '';
  let stable = 0;
  while (Date.now() < end && !signal.aborted) {
    await sleep(SETTLE_POLL_MS, signal);
    const now = await run<string>(page, LINK_COUNT_JS).catch(() => '');
    if (now && now === last && now.startsWith('complete')) {
      if (++stable >= SETTLE_STABLE_POLLS) return;
    } else {
      stable = 0;
      last = now;
    }
  }
}

/**
 * Opens the careers page (or a job board's results page) and collects links from up to `maxPages` pages
 * ("Next" / "Load more"; default 25). `allHosts` keeps links on social / job-listing hosts (job boards).
 */
export async function collectLinks(
  page: Page,
  startUrl: string,
  signal: AbortSignal,
  opts: { allHosts?: boolean; maxPages?: number } = {},
): Promise<{ links: PageLink[]; pages: number }> {
  const js = collectLinksJs(!!opts.allHosts);
  const maxPages = opts.maxPages ?? MAX_PAGES;
  const all = new Map<string, string>();
  const addAll = (links: PageLink[]): number => {
    let added = 0;
    for (const l of links) {
      const prev = all.get(l.url);
      if (prev === undefined) added++;
      if (prev === undefined || l.text.length > prev.length) all.set(l.url, l.text);
    }
    return added;
  };

  await navigate(page, startUrl);
  await settle(page, signal);
  addAll(await run<PageLink[]>(page, js));

  let pages = 1;
  while (pages < maxPages && !signal.aborted) {
    const clicked = await run<boolean>(page, CLICK_NEXT_JS).catch(() => false);
    if (!clicked) break;
    await settle(page, signal);
    const added = addAll(await run<PageLink[]>(page, js).catch(() => []));
    if (added === 0) break;
    pages++;
  }
  return { links: [...all].map(([url, text]) => ({ url, text })), pages };
}


/** Job advert text of a page (JobPosting data, main block or body). */
export async function readJobDescription(page: Page, url: string, signal: AbortSignal): Promise<string> {
  await navigate(page, url);
  await settle(page, signal);
  return (await run<string>(page, READ_DESCRIPTION_JS)) ?? '';
}
