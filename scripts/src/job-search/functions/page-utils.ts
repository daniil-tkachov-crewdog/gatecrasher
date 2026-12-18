// Helpers shared by the job search steps: plain GET, HTML → text / title / links / JobPosting data, title matching,
// a small worker pool and JSON extraction from AI answers. Ported from Job Spammer steps/scriptedFilter.ts + jobSources.ts.
import { safeFetch } from '../../shared/net-guard';
export const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

export const JOB_URL_RE = /(job|career|vacanc|position|opening|role|recruit|hiring|opportunit)/i;
export const JUNK_URL_RE =
  /(terms|privacy|cookie|legal|polic|accessibility|sitemap|login|log-in|signin|sign-in|register|signup|sign-up|blog|news|press|investor|modern-slavery|contact|about-us)/i;
/** Never a company's own website or careers site: job-listing sites, professional / social networks and search engines. */
export const BANNED_HOST =
  /(^|\.)(linkedin|indeed|glassdoor|reed|totaljobs|cv-library|cvlibrary|monster|ziprecruiter|simplyhired|careerbuilder|adzuna|jooble|talent|jobsite|jobserve|caterer|cwjobs|guardianjobs|workcircle|careerjet|neuvoo|jobrapido|jobtome|whatjobs|lensa|dice|hired|wellfound|angel|otta|welcometothejungle|seek|jora|naukri|stepstone|xing|totaljobsgroup|google|bing|yahoo|duckduckgo|facebook|twitter|x|instagram|youtube|tiktok|reddit|gumtree|craigslist|upwork|fiverr|freelancer)\.[a-z.]+$/i;
/** A careers / jobs site on its own host (careers.company.com, jobs.company.com, search.jobs.company, company.jobs). */
export const CAREERS_HOST_RE = /(^|[.-])(careers?|jobs?|vacanc(y|ies)|recruit(ing|ment)?|talent|join(us)?|apply|hiring|work(with|for)us)([.-]|$)/i;
export const FILE_RE = /\.(pdf|docx?|xlsx?|pptx?|zip|jpe?g|png|gif|svg|webp|ico|mp4|mp3|css|js|json|xml|rss|txt)$/i;
const STOP_WORDS = new Set(['and', 'or', 'of', 'the', 'a', 'an', 'to', 'for', 'in', 'at', '&', '-', '/']);

export const errText = (err: unknown): string => (err instanceof Error ? err.message : String(err));
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Most bytes read from one download; the rest is dropped (keeps memory low on huge pages / sitemaps). */
export const MAX_PAGE_BYTES = 4 * 1024 * 1024;

/** The response body as text, reading at most `max` bytes. */
export async function readCapped(res: Response, max = MAX_PAGE_BYTES): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      text += decoder.decode(value, { stream: true });
      if (size >= max) break;
    }
  } finally {
    void reader.cancel().catch(() => undefined);
  }
  return text + decoder.decode();
}

/** GET with a time limit (body capped at MAX_PAGE_BYTES); throws on HTTP errors. */
/** Downloads a page (redirects followed). `url` is the final address after redirects. */
export async function getPage(url: string, signal: AbortSignal, timeoutMs: number): Promise<{ html: string; type: string; url: string }> {
  const res = await safeFetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
  });
  if (!res.ok) {
    void res.body?.cancel();
    throw new Error(`HTTP ${res.status}`);
  }
  return { html: await readCapped(res), type: res.headers.get('content-type') ?? '', url: res.url || url };
}

export function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCharCode(Number(n)));
}

export function pageText(html: string): string {
  return decodeEntities(html.replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

export function pageTitleOf(html: string): string {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m?.[1] ? decodeEntities(m[1]).replace(/\s+/g, ' ').trim() : '';
}

export function hrefsOf(html: string): string[] {
  return [...html.matchAll(/<a\b[^>]*?\bhref\s*=\s*["']([^"']+)["']/gi)].map((m) => decodeEntities(m[1] ?? ''));
}

/** Google's job data (schema.org JobPosting) from the page, if any. */
export function jobPostingOf(html: string): { title: string; location: string } | null {
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try {
      data = JSON.parse((m[1] ?? '').trim());
    } catch {
      continue;
    }
    const stack: unknown[] = [data];
    while (stack.length) {
      const node = stack.pop();
      if (Array.isArray(node)) stack.push(...node);
      else if (node && typeof node === 'object') {
        const o = node as Record<string, unknown>;
        const type = o['@type'];
        if (type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))) {
          return {
            title: String(o.title ?? ''),
            location: `${JSON.stringify(o.jobLocation ?? '')} ${JSON.stringify(o.applicantLocationRequirements ?? '')} ${String(o.jobLocationType ?? '')}`,
          };
        }
        if (o['@graph']) stack.push(o['@graph']);
      }
    }
  }
  return null;
}

/** Index of the first job title word in the text if every meaningful title word is present, else -1. Empty title = 0. */
export function titleMatcher(jobTitle: string): (text: string) => number {
  const words = jobTitle.toLowerCase().split(/[\s,/&()-]+/).filter((w) => w && !STOP_WORDS.has(w));
  if (!words.length) return () => 0;
  const res = words.map((w) => new RegExp(`\\b${escapeRe(w)}`, 'i'));
  const first = new RegExp(`\\b${escapeRe(words[0]!)}`, 'i');
  return (text) => (res.every((r) => r.test(text)) ? Math.max(0, text.search(first)) : -1);
}


/** A word's stem for role matching: designer / design / designing → "design"; developer → "develop"; engineers → "engineer". */
export function roleStem(word: string): string {
  const w = word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  if (w.length <= 4) return w;
  return w.replace(/(ers|er|ors|or|ing|ment|s)$/, '');
}

/**
 * The advert title is for one of the searched job titles: it contains the role (the last meaningful word of the job
 * title, e.g. "designer" of "Web designer"), in any form (Designer, Design). "Software Engineer" or "Product Manager"
 * for "Web designer" → false. No job title searched → true.
 */
export function titleMatchesRole(jobTitles: string[], advertTitle: string): boolean {
  const titles = jobTitles.map((t) => t.trim()).filter(Boolean);
  if (!titles.length) return true;
  const advertStems = new Set(advertTitle.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(roleStem));
  return titles.some((t) => {
    const words = t.toLowerCase().split(/[\s,/&()-]+/).filter((w) => w && !STOP_WORDS.has(w));
    const role = words[words.length - 1];
    return !!role && advertStems.has(roleStem(role));
  });
}

/** Runs `fn` over `items`, `limit` at a time. Stops starting new items once `signal` is aborted. */
export async function pool<T>(items: T[], limit: number, signal: AbortSignal, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length && !signal.aborted) await fn(items[next++]!);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

function balancedBlock(text: string, open: string): string | null {
  const close = open === '{' ? '}' : ']';
  const start = text.indexOf(open);
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (ch === '\\') i++;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === open) depth++;
    else if (ch === close && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

/** Finds the JSON in an AI answer: whole text, a ```json block, or the first balanced {...} / [...] block. */
export function extractJson(output: string): unknown {
  const tries: string[] = [output.trim()];
  const fenced = output.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) tries.push(fenced[1].trim());
  for (const open of ['{', '[']) {
    const block = balancedBlock(output, open);
    if (block) tries.push(block);
  }
  for (const t of tries) {
    try {
      return JSON.parse(t);
    } catch {
      /* next candidate */
    }
  }
  throw new Error('No valid JSON found in the AI answer');
}

/** "Fail" label with model info for AI log lines. */
export const aiLabel = (res: { model: string; webSearch: boolean }): string => `${res.model}${res.webSearch ? ', web search on' : ''}`;

/** Per-step AI overrides: empty model / null web search = the admin default (Admin → Settings). */
export function stepAi(o: { model: string; webSearch: boolean | null } | undefined): { model?: string; webSearch?: boolean } {
  return { ...(o?.model ? { model: o.model } : {}), ...(typeof o?.webSearch === 'boolean' ? { webSearch: o.webSearch } : {}) };
}
