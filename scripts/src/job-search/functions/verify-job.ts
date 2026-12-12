// "Job verification" step (Web search branch 2.1.2, Database search branch 2.2.3): opens each job page live in the app's
// Browser tab and keeps it only if
// 1. it loads with no error (HTTP status below 400),
// 2. it is a job advert: Google job data (schema.org JobPosting), or 2+ signals from the job advert words plus the job
//    title and location of the run, and
// 3. it has a way to apply: an apply form, an Apply button / link, or an email address the company wants the CV sent to,
// 4. it is for the job searched: one AI call reads the advert (synonyms count: "Frontend Engineer" = "Front-end developer").
// The keyword lists and the AI prompt come from Admin → Workflow → Job verification settings. The page and every frame
// in it (embedded job boards) are checked.
import type { Frame } from 'playwright-core';
import type { JobAdvert, WorkflowContext } from '../../pipeline/types';
import { defaultVerifySettings, type VerifyStepSettings } from '../../shared/contracts';
import { fillTemplate } from '../../shared/template';
import type { JsonFormat } from '../../shared/ai';
import { isPageTimeout, PAGE_LOAD_MS, PAGE_READ_MS, recoverPage, withTimeout } from '../../shared/page-timeouts';
import { navigate, settle } from './browser-page';
import type { EntryLists } from './entry-data';
import { aiLabel, errText, extractJson, stepAi, titleMatcher } from './page-utils';

const VERIFY_TIMEOUT_MS = PAGE_LOAD_MS;
/** Most characters of the advert page sent to the job match AI call. */
const MATCH_PAGE_CHARS = 12_000;

const MATCH_FORMAT: JsonFormat = {
  name: 'job_match',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['match', 'reason'],
    properties: { match: { type: 'boolean' }, reason: { type: 'string' } },
  },
};

/** The AI answer: unreadable → match (the job is kept rather than lost). */
export function parseMatch(output: string): { match: boolean; reason: string } {
  const d = (extractJson(output) ?? {}) as { match?: unknown; reason?: unknown };
  return { match: d.match !== false, reason: typeof d.reason === 'string' ? d.reason : '' };
}
const MIN_ADVERT_SIGNALS = 2;

export type ApplyMethod = 'form' | 'button' | 'email';

export interface ApplyFound {
  method: ApplyMethod;
  /** Button text, form description or email address. */
  detail: string;
}

interface FrameScan {
  apply: ApplyFound[];
  /** Job advert words found on the page. */
  advertWords: string[];
  jobPosting: boolean;
  /** Employer named in the page's Google job data ('' if none). */
  employer: string;
  /** The advert's own job title: Google job data title, else the main heading, else the page title. */
  title: string;
  text: string;
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Regex source matching any of the phrases as whole words (any letters, any language). */
export function phrasesRe(words: string[]): string {
  const clean = [...new Set(words.map((w) => w.trim().toLowerCase()).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!clean.length) return '(?!)';
  return `(?:^|[^\\p{L}\\p{N}])(${clean.map((w) => escapeRe(w).replace(/\s+/g, '[\\s\\-]+')).join('|')})(?=$|[^\\p{L}\\p{N}])`;
}

// Runs in each frame with the keyword regexes: apply forms, Apply buttons / links, apply emails, job advert words.
const SCAN_FN = `(cfg) => {
  const re = (src) => new RegExp(src, 'iu')
  const reAll = (src) => new RegExp(src, 'giu')
  const BUTTON = re(cfg.button), FORM = reAll(cfg.form), EMAIL = re(cfg.email), ADVERT = reAll(cfg.advert)
  const MAILBOX = re('^(' + cfg.mailboxes + ')')
  const apply = []
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }
  const label = (el) => (el.innerText || el.value || el.getAttribute('aria-label') || el.title || '').replace(/\\s+/g, ' ').trim()

  // 1. Apply form: a file upload, or 2+ form field words in its labels / names / placeholders.
  for (const f of document.querySelectorAll('form')) {
    if (!visible(f)) continue
    if (f.querySelector('input[type=search]') || /search|newsletter|subscribe|login|sign.?in/i.test((f.action || '') + ' ' + (f.id || '') + ' ' + (f.className || ''))) continue
    if (f.querySelector('input[type=file]')) { apply.push({ method: 'form', detail: 'Form with a file upload' }); continue }
    const fieldText = [...f.querySelectorAll('label, input, textarea, select')].map((e) => [e.innerText, e.name, e.id, e.placeholder, e.getAttribute('aria-label')].filter(Boolean).join(' ')).join(' | ')
    const hits = new Set([...fieldText.matchAll(FORM)].map((m) => m[1].toLowerCase()))
    if (hits.size >= 2 && f.querySelector('button, input[type=submit]')) apply.push({ method: 'form', detail: 'Form fields: ' + [...hits].slice(0, 6).join(', ') })
  }

  // 2. Apply button or link.
  for (const el of document.querySelectorAll('a, button, input[type=submit], input[type=button], [role=button]')) {
    const t = label(el)
    if (t && t.length <= 60 && BUTTON.test(t) && visible(el)) { apply.push({ method: 'button', detail: t }); break }
  }

  // 3. Apply email: a mailto link or an address whose mailbox starts with an apply email word, or with one written next to it.
  const NOT = /^(privacy|press|media|no-?reply|dpo|gdpr|legal|abuse|support|sales|marketing|billing|accounts?)@/i
  const emails = new Set()
  const check = (addr, around) => { if (addr && !NOT.test(addr) && (MAILBOX.test(addr) || EMAIL.test(around))) emails.add(addr) }
  for (const a of document.querySelectorAll('a[href^="mailto:" i]')) {
    const addr = decodeURIComponent(a.getAttribute('href').slice(7).split('?')[0]).trim().toLowerCase()
    check(addr, ((a.closest('p, li, div, section') || a).innerText || '').slice(0, 600))
  }
  const text = document.body ? document.body.innerText : ''
  for (const m of text.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}/gi)) check(m[0].toLowerCase(), text.slice(Math.max(0, m.index - 250), m.index + m[0].length + 100))
  for (const e of emails) apply.push({ method: 'email', detail: e })

  // 4. Job advert words and Google job data.
  const advertWords = [...new Set([...text.matchAll(ADVERT)].map((m) => m[1].toLowerCase()))]
  const ld = [...document.querySelectorAll('script[type="application/ld+json"]')]
  const jobPosting = ld.some((s) => /"@type"\\s*:\\s*(\\[[^\\]]*)?"JobPosting"/.test(s.textContent || ''))
  let employer = ''
  let postingTitle = ''
  const findEmployer = (o) => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) { o.forEach(findEmployer); return }
    const org = o.hiringOrganization
    if (org && !employer) employer = String((typeof org === 'string' ? org : org.name) || '').trim()
    if (!postingTitle && /JobPosting/.test(String(o['@type'])) && o.title) postingTitle = String(o.title).trim()
    if (o['@graph']) findEmployer(o['@graph'])
  }
  for (const s of ld) { try { findEmployer(JSON.parse(s.textContent || '')) } catch {} }
  const h1 = [...document.querySelectorAll('h1')].map((h) => (h.innerText || '').replace(/\s+/g, ' ').trim()).find((t) => t && t.length < 200) || ''
  const title = (postingTitle || h1 || document.title || '').replace(/\s+/g, ' ').trim().slice(0, 200)
  return { apply, advertWords, jobPosting, employer: employer.slice(0, 200), title, text: text.slice(0, 200000) }
}`;

async function scanFrames(frames: Frame[], s: VerifyStepSettings): Promise<FrameScan> {
  const mailboxes = s.applyEmailWords.map((w) => w.trim().toLowerCase()).filter((w) => /^[a-z0-9._-]+$/.test(w)).map(escapeRe).join('|') || '(?!)';
  const cfg = { button: phrasesRe(s.applyButtonWords), form: phrasesRe(s.applyFormWords), email: phrasesRe(s.applyEmailWords), advert: phrasesRe(s.jobAdvertWords), mailboxes };
  const all: FrameScan = { apply: [], advertWords: [], jobPosting: false, employer: '', title: '', text: '' };
  const end = Date.now() + PAGE_READ_MS;
  for (const [i, f] of frames.entries()) {
    const leftMs = end - Date.now();
    if (leftMs < 500) break;
    // The main page not answering = the page is given up; a frame not answering is skipped.
    const scan = withTimeout(f.evaluate(`(${SCAN_FN})(${JSON.stringify(cfg)})`) as Promise<FrameScan>, leftMs, 'Read the page');
    const r = i === 0 ? await scan : await scan.catch(() => null);
    if (!r) continue;
    all.apply.push(...r.apply);
    all.advertWords.push(...r.advertWords);
    all.jobPosting ||= r.jobPosting;
    all.employer ||= r.employer ?? '';
    all.title ||= r.title ?? '';
    all.text += `\n${r.text}`;
  }
  const seen = new Set<string>();
  all.apply = all.apply.filter((a) => !seen.has(`${a.method}|${a.detail}`) && seen.add(`${a.method}|${a.detail}`));
  all.advertWords = [...new Set(all.advertWords)];
  return all;
}

/** Job advert check: Google job data, or 2+ signals (advert words + job title + location). Returns the signals found. */
function advertSignals(scan: FrameScan, lists: EntryLists): string[] {
  const signals = [...scan.advertWords];
  const title = lists.JOB_TITLE[0];
  if (title && titleMatcher(title)(scan.text) >= 0) signals.push(`job title "${title}"`);
  const place = lists.LOCATION[0]?.split(/[,;/()]/)[0]?.trim();
  if (place && new RegExp(`(^|[^\\p{L}])${escapeRe(place)}($|[^\\p{L}])`, 'iu').test(scan.text)) signals.push(`location "${place}"`);
  return signals;
}

const describe = (found: ApplyFound[]): string =>
  (['form', 'button', 'email'] as const)
    .map((m) => {
      const xs = found.filter((f) => f.method === m).map((f) => f.detail);
      return xs.length ? `${m === 'form' ? 'Apply form' : m === 'button' ? 'Apply button' : 'Apply email'}: ${xs.join(', ')}` : '';
    })
    .filter(Boolean)
    .join(' · ');

/** Keeps the job pages that are live, are job adverts and have a way to apply. Null if the run is stopped. */
export async function verifyJobs(ctx: WorkflowContext, jobs: JobAdvert[], lists: EntryLists): Promise<JobAdvert[] | null> {
  const s = ctx.settings.verify ?? defaultVerifySettings();
  const kept: JobAdvert[] = [];
  const dropped: string[] = [];
  const drop = async (job: JobAdvert, why: string, details = ''): Promise<void> => {
    dropped.push(`${job.url} — ${why}`);
    await ctx.log.add('data', `Dropped (${why}): ${job.title || job.url}`, `${job.url}${details ? `\n${details}` : ''}`);
  };
  for (const job of jobs) {
    if (!(await ctx.checkpoint())) return null;
    try {
      const page = await ctx.page();
      const code = await navigate(page, job.url, VERIFY_TIMEOUT_MS);
      if (code >= 400) {
        await drop(job, `not live, HTTP ${code}`);
        continue;
      }
      await settle(page, ctx.signal);
      if (ctx.signal.aborted) return null;
      const scan = await scanFrames(page.frames(), s);
      const signals = advertSignals(scan, lists);
      const isAdvert = scan.jobPosting || signals.length >= MIN_ADVERT_SIGNALS;
      const why = `Job advert: ${scan.jobPosting ? 'Google job data' : ''}${scan.jobPosting && signals.length ? ', ' : ''}${signals.join(', ') || (scan.jobPosting ? '' : 'nothing found')}`;
      if (!isAdvert) {
        await drop(job, 'not a job advert', why);
        continue;
      }
      if (!scan.apply.length) {
        await drop(job, 'no apply form, button or email', why);
        continue;
      }
      // The advert must be for the job searched: the AI reads it (no job title searched → no call).
      const advertTitle = scan.title || job.title;
      if (lists.JOB_TITLE.length) {
        const ai = s.match ?? defaultVerifySettings().match;
        const any = (l: string[]): string => l.join(', ') || 'any';
        const prompt = fillTemplate(ai.prompt, {
          JOB_TITLE: any(lists.JOB_TITLE),
          LOCATION: any(lists.LOCATION),
          SENIORITY: any(lists.SENIORITY),
          JOB_TYPE: any(lists.JOB_TYPE),
          SECTOR: any(lists.SECTOR),
          PAGE_URL: job.url,
          ADVERT_TITLE: advertTitle || '(none)',
          PAGE: scan.text.replace(/\s+/g, ' ').trim().slice(0, MATCH_PAGE_CHARS) || '(empty page)',
        });
        try {
          const res = await ctx.ai(prompt, { format: MATCH_FORMAT, ...stepAi(ai) });
          const m = parseMatch(res.output);
          const details = `Advert title: "${advertTitle || '(none)'}" — searched: ${lists.JOB_TITLE.join(', ')}\nAI (${aiLabel(res)}): ${m.reason || '—'}`;
          if (!m.match) {
            await drop(job, 'not the job searched', details);
            continue;
          }
          await ctx.log.add('ai', `Job match: ${advertTitle || job.url}`, details);
        } catch (err) {
          if (ctx.signal.aborted) return null;
          // AI call failed: the job is kept rather than lost.
          await ctx.log.add('data', `Job match AI call failed, job kept: ${advertTitle || job.url}`, errText(err));
        }
      }
      // Job board adverts: the employer comes from the page's job data when it has one.
      const withTitle = scan.title ? { ...job, title: scan.title } : job;
      const verified = job.board && scan.employer ? { ...withTitle, company: scan.employer } : withTitle;
      kept.push(verified);
      await ctx.log.add('data', `Verified: ${verified.title || verified.url} — ${verified.company}`, `${verified.url}\n${why}\n${describe(scan.apply)}`);
    } catch (err) {
      if (ctx.signal.aborted) return null;
      if (isPageTimeout(err)) await recoverPage(await ctx.page());
      await drop(job, isPageTimeout(err) ? errText(err) : `not live, ${errText(err)}`);
    }
  }
  if (dropped.length) await ctx.log.add('data', `Job verification: ${dropped.length} pages dropped`, dropped.join('\n'));
  return kept;
}
