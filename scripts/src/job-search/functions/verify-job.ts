// "Job verification" step (Web search branch 2.1.2, Database search branch 2.2.3): opens each job page live in the app's
// Browser tab and keeps it only if
// 1. it loads with no error (HTTP status below 400), and
// 2. it has a way to apply: an apply form, an Apply button / link, or an email address the company wants the CV sent to.
// The page and every frame in it (embedded job boards) are checked. No AI.
import type { Frame } from 'playwright-core';
import type { JobAdvert, WorkflowContext } from '../../pipeline/types';
import { navigate, settle } from './browser-page';
import { errText } from './page-utils';

const VERIFY_TIMEOUT_MS = 45_000;

export type ApplyMethod = 'form' | 'button' | 'email';

export interface ApplyFound {
  method: ApplyMethod;
  /** Button text, form description or email address. */
  detail: string;
}

// Runs in the page (each frame): finds apply forms, Apply buttons / links and apply email addresses.
const FIND_APPLY_JS = `(() => {
  const found = []
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }
  const label = (el) => (el.innerText || el.value || el.getAttribute('aria-label') || el.title || '').replace(/\\s+/g, ' ').trim()

  // 1. Apply form: a form (or the page) with a CV upload, or with name/email fields and a submit button.
  for (const f of document.querySelectorAll('form')) {
    if (!visible(f)) continue
    const file = f.querySelector('input[type=file]')
    const email = f.querySelector('input[type=email], input[name*=email i], input[id*=email i]')
    const name = f.querySelector('input[name*=name i], input[id*=name i], input[autocomplete*=name]')
    const submit = f.querySelector('button, input[type=submit]')
    const search = f.querySelector('input[type=search]') || /search|newsletter|subscribe|login|sign.?in/i.test((f.action || '') + ' ' + (f.id || '') + ' ' + (f.className || ''))
    if (search) continue
    if (file) found.push({ method: 'form', detail: 'Form with a CV / file upload' })
    else if (email && name && submit && f.querySelectorAll('input, textarea, select').length >= 3) found.push({ method: 'form', detail: 'Form with name and email fields' })
  }

  // 2. Apply button or link.
  const APPLY = /^(apply|apply now|apply here|apply online|apply today|apply for (this|the) (job|role|position|vacancy)|apply to (this|the) (job|role|position)|easy apply|quick apply|submit (your |an )?application|send (your |an )?(application|cv|resume)|start (your |an )?application|begin application|i'?m interested|bewerben|jetzt bewerben|postuler|candidatar(se)?|solliciteer)( now)?[!.›»→ ]*$/i
  for (const el of document.querySelectorAll('a, button, input[type=submit], input[type=button], [role=button]')) {
    const t = label(el)
    if (t && t.length <= 60 && APPLY.test(t) && visible(el)) { found.push({ method: 'button', detail: t }); break }
  }

  // 3. Email the company wants the CV sent to: a mailto link or an address written near apply / CV words.
  const JOBS_BOX = /^(jobs?|careers?|recruit(ment|ing)?|hr|talent|people|hiring|cv|apply|applications?|vacanc(y|ies)|work|join)/i
  const NEAR = /(apply|application|cv|resume|résumé|curriculum|send|submit|cover letter)/i
  const NOT = /^(privacy|press|media|info@.*\\.(png|jpg)|no-?reply|dpo|gdpr|legal|abuse|support|sales|marketing)/i
  const emails = new Set()
  for (const a of document.querySelectorAll('a[href^="mailto:" i]')) {
    const addr = decodeURIComponent(a.getAttribute('href').slice(7).split('?')[0]).trim().toLowerCase()
    if (!addr || NOT.test(addr)) continue
    const around = ((a.closest('p, li, div, section') || a).innerText || '').slice(0, 600)
    if (JOBS_BOX.test(addr) || NEAR.test(around)) emails.add(addr)
  }
  const text = document.body ? document.body.innerText : ''
  for (const m of text.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}/gi)) {
    const addr = m[0].toLowerCase()
    if (NOT.test(addr)) continue
    const around = text.slice(Math.max(0, m.index - 250), m.index + addr.length + 100)
    if (JOBS_BOX.test(addr) || NEAR.test(around)) emails.add(addr)
  }
  for (const e of emails) found.push({ method: 'email', detail: e })
  return found
})()`;

/** Every apply method on the loaded page, frames included (embedded job boards). */
async function findApply(frames: Frame[]): Promise<ApplyFound[]> {
  const all: ApplyFound[] = [];
  for (const f of frames) {
    const res = (await f.evaluate(FIND_APPLY_JS).catch(() => [])) as ApplyFound[];
    all.push(...res);
  }
  const seen = new Set<string>();
  return all.filter((a) => !seen.has(`${a.method}|${a.detail}`) && seen.add(`${a.method}|${a.detail}`));
}

const describe = (found: ApplyFound[]): string =>
  (['form', 'button', 'email'] as const)
    .map((m) => {
      const xs = found.filter((f) => f.method === m).map((f) => f.detail);
      return xs.length ? `${m === 'form' ? 'Apply form' : m === 'button' ? 'Apply button' : 'Apply email'}: ${xs.join(', ')}` : '';
    })
    .filter(Boolean)
    .join(' · ');

/** Keeps the job pages that are live and have a way to apply. Null if the run is stopped. */
export async function verifyJobs(ctx: WorkflowContext, jobs: JobAdvert[]): Promise<JobAdvert[] | null> {
  const kept: JobAdvert[] = [];
  const dropped: string[] = [];
  for (const job of jobs) {
    if (!(await ctx.checkpoint())) return null;
    const name = job.title || job.url;
    try {
      const page = await ctx.page();
      const code = await navigate(page, job.url, VERIFY_TIMEOUT_MS);
      if (code >= 400) {
        dropped.push(`${job.url} — not live (HTTP ${code})`);
        await ctx.log.add('data', `Not live (HTTP ${code}): ${name}`, job.url);
        continue;
      }
      await settle(page, ctx.signal);
      if (ctx.signal.aborted) return null;
      const found = await findApply(page.frames());
      if (!found.length) {
        dropped.push(`${job.url} — no apply form, button or email`);
        await ctx.log.add('data', `No way to apply: ${name}`, job.url);
        continue;
      }
      kept.push(job);
      await ctx.log.add('data', `Live, can apply: ${name} — ${job.company}`, `${job.url}\n${describe(found)}`);
    } catch (err) {
      if (ctx.signal.aborted) return null;
      dropped.push(`${job.url} — not live (${errText(err)})`);
      await ctx.log.add('data', `Not live (${errText(err)}): ${name}`, job.url);
    }
  }
  if (dropped.length) await ctx.log.add('data', `Job verification: ${dropped.length} pages dropped`, dropped.join('\n'));
  return kept;
}
