// Scripted branch, step 3 "Filter out potential job adverts". Company's own domain only (and its subdomains).
// For each company:
// 1. Collect URLs: job-looking URLs from the sitemap(s) and every link on the careers page (browser if the page is
//    built by JavaScript). Junk URLs dropped. Max "Collect URLs per company".
// 2. AI check: one AI call with the collected URLs; keeps only URLs that (most likely) lead to career pages.
// 3. Read each page: GET each kept URL (N at a time, with a wait limit). Links one level deeper from job-looking
//    pages go through the AI check and are read too.
// 4. Decide whether to keep each page: AI calls (up to 20 pages each) with the URL, title and text of each page read.
// Ported from Job Spammer steps/scriptedFilter.ts.
import type { JsonFormat } from '../../shared/ai';
import type { AiCallSettings } from '../../shared/contracts';
import { fillTemplate } from '../../shared/template';
import type { SourceCompany, WorkflowContext } from '../../pipeline/types';
import { browserText, collectLinks } from './browser-page';
import type { EntryValues } from './entry-data';
import { FILE_RE, JOB_URL_RE, JUNK_URL_RE, aiLabel, decodeEntities, errText, extractJson, getPage, hrefsOf, jobPostingOf, pageText, pageTitleOf, pool, snippetOf, titleMatcher } from './page-utils';

export interface Candidate {
  url: string;
  pageTitle: string;
  snippet: string;
}

export interface FilterResult {
  company: SourceCompany;
  candidates: Candidate[];
}

const MAX_SITEMAPS = 10;
const MAX_BROWSER_PAGES = 20;
const EMPTY_TEXT_CHARS = 300;
const SNIPPET_CHARS = 800;
const PAGE_TEXT_CHARS = 1500;
const KEEP_BATCH = 20;
const MAX_ROUNDS = 3;

const URLS_FORMAT: JsonFormat = {
  name: 'urls',
  schema: { type: 'object', additionalProperties: false, required: ['urls'], properties: { urls: { type: 'array', items: { type: 'string' } } } },
};

type PageResult = { status: 'kept'; candidate: Candidate } | { status: 'not career page' | 'not kept by AI' | 'not html' | 'failed'; note?: string };

interface PageRead {
  url: string;
  title: string;
  jobData: string;
  text: string;
}

function onDomain(url: URL, domain: string): boolean {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  return host === domain || host.endsWith(`.${domain}`);
}

/** Normalised absolute URL on the company's domain, or null if it is off-domain / junk / a file. */
export function cleanUrl(raw: string, base: string, domain: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.trim(), base);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol) || !onDomain(u, domain)) return null;
  if (JUNK_URL_RE.test(u.pathname) || FILE_RE.test(u.pathname)) return null;
  u.hash = '';
  return u.href;
}

const used = (v: string | undefined): string => (v && v !== 'any' ? v : '');

/** AI call that returns a list of URLs; only URLs that were sent are accepted. Null if the call failed. */
async function askForUrls(ctx: WorkflowContext, name: string, company: SourceCompany, ai: AiCallSettings, prompt: string, sent: string[]): Promise<Set<string> | null> {
  const task = await ctx.log.task('ai', `AI task: ${name} — ${company.name}`, prompt);
  try {
    const res = await ctx.ai(prompt, { format: URLS_FORMAT, ...(ai.model ? { model: ai.model } : {}), webSearch: ai.webSearch });
    await task.end('done');
    await ctx.log.add('ai', `AI output (${aiLabel(res)}): ${name} — ${company.name}`, res.output);
    const data = extractJson(res.output) as { urls?: unknown };
    if (!Array.isArray(data?.urls)) throw new Error('AI answer has no "urls" list');
    const allowed = new Set(sent);
    return new Set((data.urls as unknown[]).map((u) => String(u).trim()).filter((u) => allowed.has(u)));
  } catch (err) {
    if (ctx.signal.aborted) return null;
    await task.end('failed');
    await ctx.log.add('error', `AI task failed: ${name} — ${company.name}`, errText(err));
    return null;
  }
}

/** Job-looking page URLs from robots.txt sitemaps and /sitemap.xml (sitemap index files are followed). */
async function sitemapUrls(ctx: WorkflowContext, company: SourceCompany, careersUrl: string, timeoutMs: number): Promise<string[]> {
  const roots = new Set<string>([`https://${company.domain}`]);
  try {
    if (careersUrl) roots.add(new URL(careersUrl).origin);
  } catch {
    /* no careers URL */
  }
  const queue: string[] = [];
  for (const root of roots) {
    queue.push(`${root}/sitemap.xml`);
    try {
      const { html } = await getPage(`${root}/robots.txt`, ctx.signal, timeoutMs);
      for (const m of html.matchAll(/^\s*sitemap:\s*(\S+)/gim)) if (m[1]) queue.push(m[1]);
    } catch {
      /* no robots.txt */
    }
  }
  const seen = new Set<string>();
  const pages = new Set<string>();
  let read = 0;
  while (queue.length && read < MAX_SITEMAPS && !ctx.signal.aborted) {
    const sm = queue.shift()!;
    if (seen.has(sm)) continue;
    seen.add(sm);
    let xml: string;
    try {
      xml = (await getPage(sm, ctx.signal, timeoutMs)).html;
      read++;
    } catch {
      continue;
    }
    const locs = [...xml.matchAll(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi)].map((m) => decodeEntities(m[1] ?? ''));
    if (/<sitemapindex/i.test(xml)) locs.sort((a, b) => Number(JOB_URL_RE.test(b)) - Number(JOB_URL_RE.test(a))).forEach((l) => queue.push(l));
    else
      for (const l of locs) {
        const clean = cleanUrl(l, sm, company.domain);
        if (clean && JOB_URL_RE.test(new URL(clean).pathname)) pages.add(clean);
      }
  }
  await ctx.log.add('search', `Sitemap: ${pages.size} job-looking URLs — ${company.name}`, `${read} sitemap file${read === 1 ? '' : 's'} read\n${[...pages].join('\n') || 'None'}`);
  return [...pages];
}

/** Links on the careers page: GET first; the browser if the page is built by JavaScript. */
async function careersPageLinks(ctx: WorkflowContext, company: SourceCompany, careersUrl: string, timeoutMs: number): Promise<string[]> {
  const fromLinks = (raw: string[], base: string): string[] => [...new Set(raw.map((h) => cleanUrl(h, base, company.domain)).filter((u): u is string => !!u))];
  let links: string[] = [];
  try {
    const { html } = await getPage(careersUrl, ctx.signal, timeoutMs);
    links = fromLinks(hrefsOf(html), careersUrl);
    await ctx.log.add('search', `Careers page read (GET): ${links.length} links — ${company.name}`, `${careersUrl}\n\n${links.join('\n') || 'No links'}`);
  } catch (err) {
    await ctx.log.add('error', `Careers page GET failed: ${company.name}`, `${careersUrl}\n${errText(err)}`);
  }
  if (links.length >= 5 || ctx.signal.aborted) return links;

  const task = await ctx.log.task('search', `Careers page read in the browser (JavaScript page) — ${company.name}`, careersUrl);
  try {
    const res = await collectLinks(await ctx.page(), careersUrl, ctx.signal);
    const more = fromLinks(res.links.map((l) => l.url), careersUrl);
    links = [...new Set([...links, ...more])];
    await task.end('done', { details: `${careersUrl}\n${res.pages} page${res.pages === 1 ? '' : 's'} read, ${more.length} links\n\n${more.join('\n')}` });
  } catch (err) {
    await task.end('failed', { details: `${careersUrl}\n${errText(err)}` });
  }
  return links;
}

export async function filterJobAdverts(ctx: WorkflowContext, companies: SourceCompany[], values: EntryValues): Promise<FilterResult[]> {
  const s = ctx.settings.filter;
  const maxUrls = Math.max(1, Math.round(s.maxUrls));
  const timeoutMs = Math.max(1, s.timeoutSec) * 1000;
  const concurrency = Math.max(1, Math.round(s.concurrency));
  const titleAt = titleMatcher(used(values.JOB_TITLE));
  const label = (ai: AiCallSettings): string => `model ${ai.model || 'AI connectors default'}, web search ${ai.webSearch ? 'on' : 'off'}`;
  await ctx.log.add(
    'system',
    'Filter settings',
    [
      `1. Collect URLs: max ${maxUrls} per company, company's own domain only`,
      `2. AI check (career pages only): ${label(s.aiCheck)}`,
      `3. Read each page: ${concurrency} at a time, wait ${timeoutMs / 1000}s`,
      `4. Decide whether to keep each page (AI): ${label(s.aiKeep)}`,
    ].join('\n'),
  );

  // The browser tab shows one page at a time: browser reads run one after another.
  let browserChain: Promise<unknown> = Promise.resolve();
  const browserQueue = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = browserChain.then(fn, fn);
    browserChain = run.catch(() => undefined);
    return run;
  };

  const results: FilterResult[] = [];
  for (const [i, company] of companies.entries()) {
    if (!(await ctx.checkpoint())) break;
    const careersUrl = company.careersUrl ? (/^https?:\/\//i.test(company.careersUrl) ? company.careersUrl : `https://${company.careersUrl}`) : '';
    const task = await ctx.log.task('search', `Filter ${i + 1}/${companies.length}: ${company.name}`, careersUrl || company.domain);
    const vars = { ...values, COMPANY_NAME: company.name, COMPANY_DOMAIN: company.domain };

    // 1. Collect URLs.
    const depth = new Map<string, number>();
    const add = (urls: string[], d: number): void => {
      for (const u of urls) if (!depth.has(u) && depth.size < maxUrls) depth.set(u, d);
    };
    if (careersUrl) add(await careersPageLinks(ctx, company, careersUrl, timeoutMs), 1);
    else await ctx.log.add('error', `No careers page: ${company.name}`, 'Only the sitemap is used');
    if (ctx.signal.aborted) break;
    add(await sitemapUrls(ctx, company, careersUrl, timeoutMs), 2);
    if (ctx.signal.aborted) break;
    await ctx.log.add('data', `${depth.size} URLs collected — ${company.name}`, [...depth.keys()].join('\n') || 'None');

    const checked = new Map<string, PageResult>();
    const pages: PageRead[] = [];
    const aiChecked = new Set<string>();
    let browserPages = 0;

    // 3. Read one page; on level-1 job-looking pages queue their links as level 2.
    const readPage = async (url: string): Promise<void> => {
      let html = '';
      let text = '';
      try {
        const res = await getPage(url, ctx.signal, timeoutMs);
        if (res.type && !/html|xml/i.test(res.type)) {
          checked.set(url, { status: 'not html', note: res.type });
          return;
        }
        html = res.html;
        text = pageText(html);
      } catch (err) {
        if (!ctx.signal.aborted) checked.set(url, { status: 'failed', note: errText(err) });
        return;
      }
      if (depth.get(url) === 1 && JOB_URL_RE.test(new URL(url).pathname)) {
        const before = depth.size;
        add(hrefsOf(html).map((h) => cleanUrl(h, url, company.domain)).filter((u): u is string => !!u), 2);
        if (depth.size > before) await ctx.log.add('link', `+${depth.size - before} links one level deeper — ${company.name}`, url);
      }
      if (text.length < EMPTY_TEXT_CHARS && JOB_URL_RE.test(new URL(url).pathname) && browserPages < MAX_BROWSER_PAGES) {
        browserPages++;
        const t = await ctx.log.task('search', `Page read in the browser (JavaScript page) — ${company.name}`, url);
        try {
          text = (await browserQueue(async () => browserText(await ctx.page(), url, ctx.signal))).replace(/\s+/g, ' ').trim();
          await t.end('done', { details: `${url}\n${text.length} characters` });
        } catch (err) {
          await t.end('failed', { details: `${url}\n${errText(err)}` });
        }
      }
      const jp = jobPostingOf(html);
      pages.push({ url, title: jp?.title || pageTitleOf(html), jobData: jp ? `${jp.title} — ${jp.location}` : '', text });
    };

    // 2 + 3. AI check the new URLs, then read the ones it kept. Repeats for links found one level deeper.
    for (let round = 0; round < MAX_ROUNDS && !ctx.signal.aborted; round++) {
      const toCheck = [...depth.keys()].filter((u) => !aiChecked.has(u));
      if (!toCheck.length) break;
      toCheck.forEach((u) => aiChecked.add(u));
      const prompt = fillTemplate(s.aiCheck.prompt, { ...vars, URLS: toCheck.join('\n') });
      const career = await askForUrls(ctx, `AI check: ${toCheck.length} URLs`, company, s.aiCheck, prompt, toCheck);
      if (ctx.signal.aborted) break;
      if (!career) {
        for (const u of toCheck) checked.set(u, { status: 'failed', note: 'AI check failed' });
        break;
      }
      for (const u of toCheck) if (!career.has(u)) checked.set(u, { status: 'not career page' });
      const todo = toCheck.filter((u) => career.has(u));
      await ctx.log.add('ai-match', `AI check: ${todo.length}/${toCheck.length} URLs lead to career pages — ${company.name}`, todo.join('\n') || 'None');
      if (!todo.length) break;
      await ctx.log.add('search', `Reading ${todo.length} pages (GET, ${concurrency} at a time) — ${company.name}`);
      await pool(todo, concurrency, ctx.signal, readPage);
      if (!(await ctx.checkpoint())) break;
    }
    if (ctx.signal.aborted) break;

    // 4. AI decides which pages to keep, KEEP_BATCH pages per call.
    for (let b = 0; b < pages.length && !ctx.signal.aborted; b += KEEP_BATCH) {
      if (!(await ctx.checkpoint())) break;
      const batch = pages.slice(b, b + KEEP_BATCH);
      const block = batch
        .map((p, n) => `[${n + 1}] URL: ${p.url}\nTitle: ${p.title || '(none)'}${p.jobData ? `\nJob data: ${p.jobData}` : ''}\nText: ${snippetOf(p.text, titleAt, PAGE_TEXT_CHARS) || '(empty)'}`)
        .join('\n\n');
      const prompt = fillTemplate(s.aiKeep.prompt, { ...vars, PAGES: block });
      const kept = await askForUrls(ctx, `decide whether to keep ${batch.length} pages`, company, s.aiKeep, prompt, batch.map((p) => p.url));
      if (ctx.signal.aborted) break;
      for (const p of batch) {
        if (!kept) checked.set(p.url, { status: 'failed', note: 'AI decision failed' });
        else if (kept.has(p.url)) checked.set(p.url, { status: 'kept', candidate: { url: p.url, pageTitle: p.title, snippet: snippetOf(p.text, titleAt, SNIPPET_CHARS) } });
        else checked.set(p.url, { status: 'not kept by AI' });
      }
    }
    if (ctx.signal.aborted) break;

    const candidates = [...checked.values()].flatMap((r) => (r.status === 'kept' ? [r.candidate] : []));
    for (const c of candidates) await ctx.log.add('link', `Potential job advert: ${c.pageTitle || c.url}`, c.url);
    const counts = new Map<string, number>();
    for (const r of checked.values()) counts.set(r.status, (counts.get(r.status) ?? 0) + 1);
    await ctx.log.add(
      'data',
      `URLs checked: ${checked.size} — ${company.name}`,
      [...counts].map(([st, n]) => `${st}: ${n}`).join(', ') + '\n\n' + [...checked].map(([u, r]) => `[${r.status}] ${u}${'note' in r && r.note ? ` (${r.note})` : ''}`).join('\n'),
    );
    await task.end('done', { details: `${careersUrl || company.domain}\n${pages.length} pages read, ${candidates.length} potential job adverts` });
    results.push({ company, candidates });
  }
  return results;
}
