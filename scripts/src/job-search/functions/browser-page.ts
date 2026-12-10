// The run's headless browser tab (Playwright): open a page, wait until its link list stops changing, collect links,
// follow "Next" / "Load more", read the text. Ported from Job Spammer steps/webSearch.ts (Electron webview → Playwright).
import type { Frame, Page } from 'playwright-core';
import { PAGE_CALL_MS, PAGE_LOAD_MS, PAGE_READ_MS, withTimeout } from '../../shared/page-timeouts';

export interface PageLink {
  url: string;
  text: string;
}

/** Page load: a few seconds, then the page is given up (shared/page-timeouts.ts). */
const LOAD_TIMEOUT_MS = PAGE_LOAD_MS;
const SETTLE_MAX_MS = PAGE_LOAD_MS;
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

/** Runs a script in the page; rejects with PageTimeoutError when the page does not answer in `ms`. */
const run = <T>(page: Page, js: string, ms = PAGE_READ_MS): Promise<T> => withTimeout(page.evaluate(js) as Promise<T>, ms, 'Read the page');

/** Opens a URL. Returns the HTTP status (0 if unknown). Throws PageTimeoutError / a load error after `timeoutMs`. */
export async function navigate(page: Page, url: string, timeoutMs = LOAD_TIMEOUT_MS): Promise<number> {
  const res = await withTimeout(page.goto(url, { timeout: timeoutMs, waitUntil: 'domcontentloaded' }), timeoutMs + 1_000, `Open ${url}`);
  return res?.status() ?? 0;
}

/** Waits until the page has loaded and its link count stopped changing. Survives in-page navigations. */
export async function settle(page: Page, signal: AbortSignal): Promise<void> {
  const end = Date.now() + SETTLE_MAX_MS;
  let last = '';
  let stable = 0;
  while (Date.now() < end && !signal.aborted) {
    await sleep(SETTLE_POLL_MS, signal);
    let now = '';
    try {
      now = await run<string>(page, LINK_COUNT_JS, Math.min(PAGE_CALL_MS, Math.max(500, end - Date.now())));
    } catch {
      // The page does not answer: stop waiting; reading it next gives up on it after its own time limit.
      return;
    }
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
  const maxPages = opts.maxPages ?? MAX_PAGES;
  await navigate(page, startUrl);
  await settle(page, signal);
  return linksOfOpenPage(page, signal, { ...opts, maxPages });
}

/**
 * Links of the page already open in the tab, following "Next" / "Load more" up to `maxPages` pages (default 25).
 * `allHosts` keeps links on social / job-listing hosts.
 */
export async function linksOfOpenPage(
  page: Page,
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
  addAll(await run<PageLink[]>(page, js).catch(() => []));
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

// Runs in the page: marks the job search field (data-gc-search="q") and its location field (data-gc-search="loc").
// A field counts when its placeholder / label / name / id / aria-label / title contains a job word; a plain "search"
// field counts too on a careers page (careersPage). Returns which fields were found.
const MARK_SEARCH_FIELDS_JS = (jobWords: string[], locWords: string[], careersPage: boolean): string => `((jobWords, locWords, careersPage) => {
  for (const el of document.querySelectorAll('[data-gc-search]')) el.removeAttribute('data-gc-search')
  const visible = (el) => { const r = el.getBoundingClientRect(); const st = getComputedStyle(el); return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' }
  const labelOf = (el) => {
    const parts = [el.placeholder, el.name, el.id, el.getAttribute('aria-label'), el.title, el.getAttribute('aria-labelledby') && [...el.getAttribute('aria-labelledby').split(' ')].map((i) => document.getElementById(i)?.innerText || '').join(' ')]
    if (el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) parts.push(l.innerText) }
    const wrap = el.closest('label'); if (wrap) parts.push(wrap.innerText)
    return parts.filter(Boolean).join(' ').toLowerCase()
  }
  const has = (text, words) => words.some((w) => text.includes(w))
  const fields = [...document.querySelectorAll('input:not([type]), input[type=text], input[type=search]')].filter((el) => visible(el) && !el.disabled && !el.readOnly)
  let q = null, loc = null
  for (const el of fields) {
    const t = labelOf(el)
    if (!loc && has(t, locWords) && !has(t, jobWords)) { loc = el; continue }
    if (!q && (has(t, jobWords) || (careersPage && (el.type === 'search' || t.includes('search'))))) q = el
  }
  if (!q) return { q: false, loc: false }
  q.setAttribute('data-gc-search', 'q')
  if (loc && (loc.form ? loc.form === q.form : true)) loc.setAttribute('data-gc-search', 'loc'); else loc = null
  return { q: true, loc: !!loc }
})(${JSON.stringify(jobWords)}, ${JSON.stringify(locWords)}, ${careersPage})`;

/**
 * Uses the website's job search field: types the job title (and the location, if the form has a location field) and
 * presses Enter. Returns what was typed, or null when the page has no job search field.
 */
export async function useJobSearchField(
  page: Page,
  signal: AbortSignal,
  query: { jobTitle: string; location: string },
  words: { job: string[]; location: string[]; careersPage: boolean },
): Promise<string | null> {
  const found = await run<{ q: boolean; loc: boolean }>(page, MARK_SEARCH_FIELDS_JS(words.job, words.location, words.careersPage)).catch(() => ({ q: false, loc: false }));
  if (!found.q) return null;
  const q = page.locator('[data-gc-search="q"]').first();
  await withTimeout(q.fill(query.jobTitle, { timeout: PAGE_CALL_MS }), PAGE_CALL_MS + 1_000, 'Type the job title');
  let typed = `job title "${query.jobTitle}"`;
  if (found.loc && query.location) {
    await withTimeout(page.locator('[data-gc-search="loc"]').first().fill(query.location, { timeout: PAGE_CALL_MS }), PAGE_CALL_MS + 1_000, 'Type the location').then(
      () => (typed += `, location "${query.location}"`),
      () => undefined,
    );
  }
  await withTimeout(q.press('Enter', { timeout: PAGE_CALL_MS }), PAGE_CALL_MS + 1_000, 'Press Enter');
  await settle(page, signal);
  return typed;
}

// Runs in a page or frame: the visible page as clean text for the AI. Headings as "# …", list items as "- …", images as
// "(image: alt)", form fields as "[field: label]". Links and buttons become ⟦N⟧ markers (numbered from `start`) and are
// tagged data-gc-id="N" so the script can click them. Scripts, styles, SVG, hidden elements and markup are left out.
const CLEAN_PAGE_JS = (start: number, maxChars: number): string => `((start, maxChars) => {
  for (const el of document.querySelectorAll('[data-gc-id]')) el.removeAttribute('data-gc-id')
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'TEMPLATE', 'CANVAS', 'VIDEO', 'AUDIO', 'IFRAME', 'FRAME', 'OBJECT', 'EMBED', 'HEAD', 'META', 'LINK', 'MAP', 'DIALOG'])
  const BLOCK = /^(P|DIV|SECTION|ARTICLE|MAIN|HEADER|FOOTER|NAV|ASIDE|UL|OL|LI|TABLE|TR|FORM|FIELDSET|DL|DT|DD|BR|HR|BLOCKQUOTE|PRE|FIGURE|FIGCAPTION|LABEL|H1|H2|H3|H4|H5|H6)$/
  const CLICKABLE = 'a[href], button, [role=button], [role=link], [role=tab], [role=menuitem], [role=option], input[type=submit], input[type=button], summary'
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim()
  const visible = (el) => (el.checkVisibility ? el.checkVisibility({ checkVisibilityCSS: true }) : true)
  let n = start
  const lines = []
  const elements = []
  let size = 0
  let truncated = false
  let line = ''
  const push = (s) => {
    if (truncated) return
    if (size + s.length > maxChars) { truncated = true; return }
    lines.push(s)
    size += s.length + 1
  }
  const flush = () => { const t = clean(line); if (t) push(t); line = '' }
  const walk = (node) => {
    if (truncated) return
    if (node.nodeType === 3) { line += ' ' + node.nodeValue; return }
    if (node.nodeType !== 1) return
    const el = node
    const tag = el.tagName.toUpperCase()
    if (SKIP.has(tag) || !visible(el)) return
    if (el.matches(CLICKABLE)) {
      const imgs = [...el.querySelectorAll('img[alt]')].map((i) => i.alt).join(' ')
      const text = clean(el.innerText || el.value || el.getAttribute('aria-label') || el.title || imgs).slice(0, 200)
      const id = n++
      el.setAttribute('data-gc-id', String(id))
      let href = ''
      if (tag === 'A') { try { href = new URL(el.getAttribute('href'), location.href).href } catch {} }
      elements.push({ id, text, href })
      line += ' \u27E6' + id + '\u27E7'
      return
    }
    if (tag === 'IMG') { const a = clean(el.alt); if (a) line += ' (image: ' + a + ')'; return }
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      if (el.type === 'hidden') return
      const label = clean(el.placeholder || el.getAttribute('aria-label') || (el.labels && el.labels[0] && el.labels[0].innerText) || el.name)
      line += ' [field: ' + (label || el.type || 'text') + ']'
      return
    }
    const block = BLOCK.test(tag)
    if (block) flush()
    if (/^H[1-6]$/.test(tag)) line += '#'.repeat(Number(tag[1])) + ' '
    else if (tag === 'LI') line += '- '
    for (const c of el.childNodes) walk(c)
    if (el.shadowRoot) for (const c of el.shadowRoot.childNodes) walk(c)
    if (block) flush()
  }
  if (document.body) walk(document.body)
  flush()
  return { title: document.title || '', text: lines.join('\\n'), elements, truncated, next: n }
})(${start}, ${maxChars})`;

/** A link or button of the cleaned page: ⟦id⟧ in the text. `href` is '' for buttons (clicked in the page). */
export interface PageElement {
  id: number;
  text: string;
  href: string;
}

export interface CleanPage {
  title: string;
  /** The page as clean text, links and buttons as ⟦id⟧. Embedded job frames (iframes) follow the main page. */
  text: string;
  elements: PageElement[];
  /** The page was longer than maxChars and was cut. */
  truncated: boolean;
  /** Which frame each element is in (to click it). */
  frameOf: Map<number, Frame>;
}

/**
 * The page open in the tab as clean text for the AI, with its links and buttons numbered. Frames (iframes) for which
 * `includeFrame(url)` is true are added after the main page (embedded job boards). At most `maxChars` characters.
 */
/** Reads the page: at most PAGE_READ_MS for all frames together. Throws PageTimeoutError when the main page does not answer. */
export async function readCleanPage(page: Page, maxChars: number, includeFrame: (url: string) => boolean): Promise<CleanPage> {
  type Raw = { title: string; text: string; elements: PageElement[]; truncated: boolean; next: number };
  const end = Date.now() + PAGE_READ_MS;
  const main = (await withTimeout(page.mainFrame().evaluate(CLEAN_PAGE_JS(1, maxChars)), PAGE_READ_MS, 'Read the page')) as Raw;
  const frameOf = new Map<number, Frame>(main.elements.map((e) => [e.id, page.mainFrame()]));
  let { text, truncated, next } = main;
  const elements = [...main.elements];
  for (const frame of page.frames()) {
    if (frame === page.mainFrame() || truncated || !/^https?:/.test(frame.url()) || !includeFrame(frame.url())) continue;
    const left = maxChars - text.length;
    if (left < 500) {
      truncated = true;
      break;
    }
    const leftMs = end - Date.now();
    if (leftMs < 500) {
      truncated = true;
      break;
    }
    // A frame that does not answer in the time left is skipped.
    const r = (await withTimeout(frame.evaluate(CLEAN_PAGE_JS(next, left)), leftMs, 'Read a frame').catch(() => null)) as Raw | null;
    if (!r?.text) continue;
    text += `\n\n[Embedded page: ${frame.url()}]\n${r.text}`;
    for (const e of r.elements) frameOf.set(e.id, frame);
    elements.push(...r.elements);
    truncated ||= r.truncated;
    next = r.next;
  }
  return { title: main.title, text, elements, truncated, frameOf };
}

/** Clicks a numbered button of the cleaned page and waits for the page to settle. */
export async function clickElement(frame: Frame, id: number, signal: AbortSignal, page: Page): Promise<void> {
  await withTimeout(frame.locator(`[data-gc-id="${id}"]`).first().click({ timeout: PAGE_CALL_MS }), PAGE_CALL_MS + 1_000, 'Click the button');
  await settle(page, signal);
}

/** Job advert text of a page (JobPosting data, main block or body). */
export async function readJobDescription(page: Page, url: string, signal: AbortSignal): Promise<string> {
  await navigate(page, url);
  await settle(page, signal);
  return (await run<string>(page, READ_DESCRIPTION_JS)) ?? '';
}
