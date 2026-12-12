// Fill the application form: reads the current page for the AI (summary, form fields and buttons with ids, the whole
// text when the app is stuck) and carries out the AI's actions. Every frame is read (cross-origin iframes included);
// each field gets a data-gc-id attribute ("e1", "e2"...) the actions point at.
// Ported from Job Spammer core/browser/browserController.ts (form reading + actions), Electron webview → Playwright.
import type { Frame, Page } from 'playwright-core';
import { pageFrames, uploadFile } from '../../shared/browser-actions';
import { PAGE_CALL_MS, PAGE_LOAD_MS, PAGE_READ_MS, withTimeout } from '../../shared/page-timeouts';

export interface FormField {
  id: string;
  kind: string;
  label: string;
  details: string;
}

export interface FormPage {
  url: string;
  title: string;
  /** URL, title, headings, error messages and the start of the text (for the prompt). */
  summary: string;
  fields: FormField[];
  /** Changes when the page or its fields change (used to see that the app is stuck on the same page). */
  signature: string;
}

export type FormAction =
  | { type: 'fill' | 'select'; id: string; value: string }
  | { type: 'check'; id: string; value: boolean }
  | { type: 'choose' | 'click' | 'upload_cv'; id: string }
  | { type: 'open_job'; id?: string };

const PAGE_TEXT_CHARS = 5_000;
const FULL_TEXT_CHARS = 40_000;
const MAX_FIELDS_PER_FRAME = 200;
const MAX_LINKS_PER_FRAME = 60;
/** Most options listed per open custom dropdown (the selected one is always listed). */
const MAX_OPTIONS_PER_LIST = 30;
const ACTION_TIMEOUT_MS = PAGE_CALL_MS;
/** Bounds one small call on an element (the page not answering = PageTimeoutError). */
const call = <T>(p: Promise<T>, what = 'Page action'): Promise<T> => withTimeout(p, ACTION_TIMEOUT_MS + 1_000, what);

// Runs in a frame: marks and describes form controls first, then buttons and links. Arg: [first id number, limits].
const READ_FIELDS_JS = `([start, maxFields, maxLinks, maxOptions]) => {
  let n = start
  // Every element matching sel, inside open shadow roots too (SmartRecruiters, Workday and other web-component forms).
  const deepAll = (sel) => {
    const out = []
    const walk = (root) => {
      for (const el of root.querySelectorAll(sel)) out.push(el)
      for (const el of root.querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot)
    }
    walk(document)
    return out
  }
  const txt = (s) => String(s || '').replace(/\\s+/g, ' ').trim()
  const vis = (el) => {
    const r = el.getBoundingClientRect()
    if (r.width <= 0 || r.height <= 0) return false
    const cs = getComputedStyle(el)
    return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0'
  }
  const labelFor = (el) => {
    if (el.id) { try { const l = el.getRootNode().querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) return l } catch {} }
    return el.closest('label')
  }
  const labelOf = (el) => {
    const parts = []
    const lb = el.getAttribute('aria-labelledby')
    if (lb) parts.push(lb.split(/\\s+/).map((id) => { const r = el.getRootNode(); return ((r.getElementById ? r.getElementById(id) : null) || document.getElementById(id) || {}).innerText || '' }).join(' '))
    const l = labelFor(el)
    if (l) parts.push(l.innerText)
    parts.push(el.getAttribute('aria-label') || '', el.getAttribute('placeholder') || '', el.getAttribute('title') || '')
    if (!txt(parts.join(' '))) {
      let p = el.parentElement
      for (let i = 0; i < 4 && p; i++, p = p.parentElement) {
        const t = txt(p.innerText)
        if (t && t.length < 250) { parts.push(t); break }
      }
    }
    if (!txt(parts.join(' ')) && el.name) parts.push(el.name)
    const fs = el.closest('fieldset')
    const lg = fs && fs.querySelector('legend')
    return txt((lg ? txt(lg.innerText) + ': ' : '') + parts.join(' ')).slice(0, 220)
  }
  for (const el of deepAll('[data-gc-id]')) el.removeAttribute('data-gc-id')
  const out = []
  const add = (el, kind, label, d) => {
    const id = 'e' + (++n)
    el.setAttribute('data-gc-id', id)
    out.push({ id, kind, label, details: d.filter(Boolean).join(', ') })
  }
  const CONTROLS = 'input, textarea, select, [contenteditable="true"], [role=combobox], [role=radio], [role=checkbox], [role=switch], [role=option], [role=listbox], [role=textbox]'
  // An open dropdown (e.g. ~240 countries) must not push the other fields and the Submit button out of the list.
  const optionsShown = new Map()
  const hidden = new Map()
  for (const el of deepAll(CONTROLS)) {
    if (out.length >= maxFields) break
    const tag = el.tagName.toLowerCase()
    const type = (el.getAttribute('type') || '').toLowerCase()
    if (tag === 'input' && ['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) continue
    const file = tag === 'input' && type === 'file'
    const box = tag === 'input' && (type === 'checkbox' || type === 'radio')
    const lab = box ? labelFor(el) : null
    if (!file && !vis(el) && !(lab && vis(lab))) continue
    const role = el.getAttribute('role')
    if (role === 'option') {
      const list = el.closest('[role=listbox]') || el.parentElement
      const shown = optionsShown.get(list) || 0
      const picked = el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-checked') === 'true'
      if (shown >= maxOptions && !picked) { hidden.set(list, (hidden.get(list) || 0) + 1); continue }
      optionsShown.set(list, shown + 1)
    }
    const kind = tag === 'select' ? 'select' : tag === 'textarea' ? 'textarea' : tag === 'input' ? (type || 'text') : role || 'textbox'
    const d = []
    if (el.required || el.getAttribute('aria-required') === 'true') d.push('required')
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') d.push('disabled')
    if (box || role === 'radio' || role === 'checkbox' || role === 'switch' || role === 'option') {
      d.push(el.checked || el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-selected') === 'true' ? 'checked' : 'unchecked')
      if (el.name) d.push('group ' + el.name)
    } else if (tag === 'select') {
      d.push('value "' + txt((el.selectedOptions[0] || {}).innerText) + '"')
      d.push('options: ' + [...el.options].slice(0, 60).map((o) => txt(o.innerText)).filter(Boolean).join(' | '))
    } else if (file) {
      d.push(el.files && el.files.length ? 'has file ' + el.files[0].name : 'no file', el.accept ? 'accepts ' + el.accept : '')
    } else if (type === 'password') {
      d.push(el.value ? 'filled' : 'empty')
    } else {
      const v = 'value' in el ? el.value : el.innerText
      d.push(v ? 'value "' + txt(v).slice(0, 100) + '"' : 'empty')
      if (role === 'combobox' || el.getAttribute('aria-haspopup')) d.push('dropdown')
    }
    if (el.getAttribute('aria-invalid') === 'true') d.push('INVALID')
    const label = role === 'option' ? txt(el.innerText || el.getAttribute('aria-label')).slice(0, 150) : labelOf(el)
    add(el, kind, label, d)
  }
  if (hidden.size) {
    const more = [...hidden.values()].reduce((a, b) => a + b, 0)
    out.push({ id: '-', kind: 'note', label: more + ' more options of an open dropdown not listed', details: 'type the wanted value into the dropdown field (fill) to filter its list, or use "select" with the option text' })
  }
  // Buttons that move the application forward are always listed, even when the field limit is reached.
  const FORWARD = /\b(submit|apply|next|continue|review|send|finish|complete|proceed)\b/i
  let links = 0
  for (const el of deepAll('button, a[href], [role=button], [role=link], [role=tab], [role=menuitem], input[type=submit], input[type=button]')) {
    if (el.hasAttribute('data-gc-id') || !vis(el)) continue
    const tag = el.tagName.toLowerCase()
    const label = txt(el.innerText || el.value || el.getAttribute('aria-label') || el.title || (el.querySelector('img') || {}).alt).slice(0, 120)
    if (!label) continue
    if (out.length >= maxFields && !(FORWARD.test(label) || (el.getAttribute('type') || '').toLowerCase() === 'submit')) continue
    const isLink = tag === 'a' || el.getAttribute('role') === 'link'
    if (isLink && ++links > maxLinks) continue
    const d = []
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') d.push('disabled')
    if (tag === 'a') d.push('href ' + String(el.getAttribute('href')).slice(0, 120))
    add(el, isLink ? 'link' : 'button', label, d)
  }
  return { fields: out, next: n }
}`;

// The page's visible text, with the text inside open shadow roots (web-component forms) added.
const DEEP_TEXT = `(() => {
  const parts = [document.body ? document.body.innerText : '']
  const walk = (root) => {
    for (const el of root.querySelectorAll('*')) {
      if (!el.shadowRoot) continue
      for (const c of el.shadowRoot.children) if (c.innerText) parts.push(c.innerText)
      walk(el.shadowRoot)
    }
  }
  try { walk(document) } catch {}
  return parts.join('\\n')
})()`;

// Runs in the main frame: title, headings, error messages and the visible text.
const READ_SUMMARY_JS = `(max) => {
  const txt = (s) => String(s || '').replace(/[ \\t]+/g, ' ').replace(/\\n\\s*\\n+/g, '\\n').trim()
  const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 }
  const heads = [...document.querySelectorAll('h1, h2, h3')].filter(vis).map((h) => txt(h.innerText)).filter(Boolean).slice(0, 12)
  const errs = [...document.querySelectorAll('[role=alert], [aria-live=assertive], .error, .errors, .invalid-feedback, .field-error, [class*="error-message"], [class*="errorMessage"]')]
    .filter(vis).map((e) => txt(e.innerText)).filter(Boolean).slice(0, 12)
  return { title: document.title, heads, errs, text: txt(${DEEP_TEXT}).slice(0, max) }
}`;

// An expression (not a function): evaluate() returns its value.
const FULL_TEXT_JS = `String(${DEEP_TEXT}).replace(/[ \\t]+/g, ' ').replace(/\\n\\s*\\n+/g, '\\n').trim()`;

/** An element handle found by frame.$ (no DOM types: the server compiles without the DOM lib). */
type El = NonNullable<Awaited<ReturnType<Frame['$']>>>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dom = any;
declare const document: Dom;
declare const CSS: Dom;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Reads the page for the AI: summary + fields of every frame, at most PAGE_READ_MS in all. Throws PageTimeoutError when
 * the main page does not answer; a frame that does not answer is skipped.
 */
export async function readFormPage(page: Page): Promise<FormPage> {
  const end = Date.now() + PAGE_READ_MS;
  const left = () => Math.max(500, end - Date.now());
  const s = ((await withTimeout(page.evaluate(`(${READ_SUMMARY_JS})(${PAGE_TEXT_CHARS})`), left(), 'Read the page').catch((err) => {
    if (err instanceof Error && err.name === 'PageTimeoutError') throw err;
    return null;
  })) ?? { title: '', heads: [], errs: [], text: '' }) as {
    title: string;
    heads: string[];
    errs: string[];
    text: string;
  };
  const fields: FormField[] = [];
  let next = 0;
  for (const frame of pageFrames(page)) {
    if (end - Date.now() < 500) break;
    const r = (await withTimeout(frame.evaluate(`(${READ_FIELDS_JS})([${next}, ${MAX_FIELDS_PER_FRAME}, ${MAX_LINKS_PER_FRAME}, ${MAX_OPTIONS_PER_LIST}])`), left(), 'Read a frame').catch(() => null)) as {
      fields: FormField[];
      next: number;
    } | null;
    if (!r) continue;
    fields.push(...r.fields);
    next = r.next;
  }
  const url = page.url();
  const summary = [
    `URL: ${url}`,
    `Title: ${s.title}`,
    s.heads.length ? `Headings: ${s.heads.join(' | ')}` : '',
    s.errs.length ? `Error messages: ${s.errs.join(' | ')}` : '',
    `Text:\n${s.text}`,
  ]
    .filter(Boolean)
    .join('\n');
  const signature = `${url.split('#')[0]}\n${s.errs.join('|')}\n${fields.map((f) => `${f.kind}|${f.label}|${f.details}`).join('\n')}`;
  return { url, title: s.title, summary, fields, signature };
}

/** Fields as prompt lines: "id | kind | label | details". */
export const describeFields = (fields: FormField[]): string =>
  fields.length ? fields.map((f) => `${f.id} | ${f.kind} | ${f.label || '—'} | ${f.details || '—'}`).join('\n') : '(no form fields or buttons found)';

/** The whole text of the page, every frame, top to bottom, at most PAGE_READ_MS in all (frames that do not answer are skipped). */
export async function readFullText(page: Page): Promise<string> {
  const parts: string[] = [];
  const end = Date.now() + PAGE_READ_MS;
  for (const [i, frame] of pageFrames(page).entries()) {
    const leftMs = end - Date.now();
    if (leftMs < 500) break;
    const t = (await withTimeout(frame.evaluate(FULL_TEXT_JS), leftMs, 'Read the page').catch(() => '')) as string;
    if (t) parts.push(i === 0 ? t : `--- frame ${frame.url()} ---\n${t}`);
  }
  return parts.join('\n\n').slice(0, FULL_TEXT_CHARS);
}

async function find(page: Page, id: string): Promise<{ el: El; frame: Frame }> {
  if (!/^e\d+$/.test(id)) throw new Error(`Unknown field id "${id}"`);
  for (const frame of pageFrames(page)) {
    const el = await call(frame.$(`[data-gc-id="${id}"]`), 'Find the field').catch(() => null);
    if (el) return { el, frame };
  }
  throw new Error(`Field ${id} is no longer on the page`);
}

const tagOf = (el: El) => call(el.evaluate((e) => `${e.tagName.toLowerCase()}:${(e.getAttribute('type') || '').toLowerCase()}`));

async function click(el: El): Promise<void> {
  try {
    await call(el.scrollIntoViewIfNeeded({ timeout: ACTION_TIMEOUT_MS })).catch(() => undefined);
    await call(el.click({ timeout: ACTION_TIMEOUT_MS }), 'Click');
  } catch {
    await call(el.evaluate((e) => (e as Dom).click()), 'Click');
  }
}

// Runs in a frame: the visible options of an open dropdown / autocomplete list (react-select, Lever location,
// Google Places, ARIA listboxes...), each marked with data-gc-opt so it can be clicked.
const OPTIONS_JS = `() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' }
  const SEL = '[role=option], [role=listbox] li, .select__option, [class*="select__option"], [class*="-option"], .dropdown-results > *, .dropdown-location, [class*="suggestion"] li, [class*="suggestion-item"], [class*="autocomplete"] li, [class*="Autocomplete"] li, .pac-item, ul[class*="results"] li, [class*="menu"] [class*="option"]'
  for (const el of document.querySelectorAll('[data-gc-opt]')) el.removeAttribute('data-gc-opt')
  const out = []
  for (const el of document.querySelectorAll(SEL)) {
    if (!vis(el) || el.getAttribute('aria-disabled') === 'true') continue
    const text = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim()
    if (!text || text.length > 300 || out.some((o) => o.text === text)) continue
    el.setAttribute('data-gc-opt', String(out.length))
    out.push({ i: out.length, text })
    if (out.length >= 80) break
  }
  return out
}`;

type Option = { i: number; text: string };

/** The best option for a value: same text, then starts with it, then contains it, then the value contains the option. */
export function pickOption(options: Option[], value: string): Option | null {
  const v = value.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!v) return null;
  const t = (o: Option) => o.text.toLowerCase();
  return (
    options.find((o) => t(o) === v) ??
    options.find((o) => t(o).startsWith(v)) ??
    options.find((o) => t(o).includes(v)) ??
    options.find((o) => o.text.length >= 2 && v.includes(t(o))) ??
    null
  );
}

/** Reads the open options in the field's frame (and the page, where portals render menus). */
async function openOptions(page: Page, frame: Frame): Promise<{ frame: Frame; options: Option[] }> {
  for (const f of frame === page.mainFrame() ? [frame] : [frame, page.mainFrame()]) {
    const options = ((await withTimeout(f.evaluate(`(${OPTIONS_JS})()`), ACTION_TIMEOUT_MS, 'Read the options').catch(() => [])) ?? []) as Option[];
    if (options.length) return { frame: f, options };
  }
  return { frame, options: [] };
}

async function clickOption(frame: Frame, o: Option): Promise<void> {
  await call(frame.locator(`[data-gc-opt="${o.i}"]`).first().click({ timeout: ACTION_TIMEOUT_MS }), 'Pick the option');
}

/** A text field that suggests values while typing (combobox / autocomplete). */
const isAutocomplete = (el: El) =>
  call(
    el.evaluate((e) => {
      const role = e.getAttribute('role') || '';
      const cls = String((e as Dom).className || '') + ' ' + String(e.parentElement ? (e.parentElement as Dom).className || '' : '');
      return (
        role === 'combobox' ||
        !!e.getAttribute('aria-autocomplete') ||
        e.getAttribute('aria-haspopup') === 'listbox' ||
        !!e.getAttribute('aria-controls') ||
        !!e.getAttribute('list') ||
        /autocomplete|location|typeahead|select__input|combobox/i.test(cls)
      );
    }),
  ).catch(() => false);

async function fill(page: Page, el: El, value: string, frame?: Frame): Promise<void> {
  try {
    await call(el.fill(value, { timeout: ACTION_TIMEOUT_MS }), 'Fill');
  } catch {
    await click(el);
    await call(page.keyboard.press('ControlOrMeta+A')).catch(() => undefined);
    await call(page.keyboard.insertText(value), 'Type');
  }
  // Type-and-pick fields (Lever "Current location", Google Places, comboboxes): the value only counts once a
  // suggestion is picked. Wait for the list and click the best match (or the first suggestion).
  if (!frame || !(await isAutocomplete(el))) return;
  for (let i = 0; i < 4; i++) {
    await sleep(600);
    const { frame: f, options } = await openOptions(page, frame);
    if (!options.length) continue;
    const best = pickOption(options, value) ?? options[0]!;
    await clickOption(f, best);
    return;
  }
}

async function select(page: Page, frame: Frame, el: El, value: string): Promise<void> {
  if ((await tagOf(el)).startsWith('select:')) {
    const ok = await call(el.selectOption({ label: value }, { timeout: ACTION_TIMEOUT_MS }))
      .catch(() => call(el.selectOption(value, { timeout: ACTION_TIMEOUT_MS })))
      .then(() => true, () => false);
    if (ok) return;
    const label = await call(el.evaluate((e, v) => {
      const low = v.toLowerCase().trim();
      const opts: Dom[] = Array.from((e as Dom).options);
      return (opts.find((o) => o.innerText.toLowerCase().trim() === low) ?? opts.find((o) => o.innerText.toLowerCase().includes(low)))?.innerText ?? '';
    }, value));
    if (!label) throw new Error(`Option "${value}" not found`);
    await call(el.selectOption({ label }, { timeout: ACTION_TIMEOUT_MS }), 'Select');
    return;
  }
  // Custom dropdown (react-select, Greenhouse, Workday...): open it, read its options, click the best match. With no
  // match, the error lists the options so the AI can answer with one of them next time.
  await click(el);
  await sleep(600);
  let { frame: f, options } = await openOptions(page, frame);
  let best = pickOption(options, value);
  if (!best && (await tagOf(el)).startsWith('input:')) {
    // A searchable dropdown: type to filter, then read again.
    await call(el.fill(value, { timeout: ACTION_TIMEOUT_MS })).catch(() => undefined);
    await sleep(700);
    ({ frame: f, options } = await openOptions(page, frame));
    best = pickOption(options, value);
  }
  if (best) return clickOption(f, best);
  await call(page.keyboard.press('Escape')).catch(() => undefined);
  throw new Error(options.length ? `Option "${value}" not found; the options are: ${options.map((o) => `"${o.text}"`).join(', ').slice(0, 800)}` : `No options opened for "${value}"`);
}

async function check(el: El, value: boolean): Promise<void> {
  const ok = await call(el.setChecked(value, { timeout: ACTION_TIMEOUT_MS })).then(() => true, () => false);
  if (ok) return;
  const checked = await call(el.evaluate((e) => (e as Dom).checked || e.getAttribute('aria-checked') === 'true'));
  if (checked === value) return;
  // Hidden custom checkbox / radio: click its label.
  const clickedLabel = await call(el.evaluate((e) => {
    const l = (e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`)) || e.closest('label');
    if (!l) return false;
    (l as Dom).click();
    return true;
  }));
  if (!clickedLabel) await click(el);
}

async function upload(page: Page, el: El, filePath: string): Promise<void> {
  const tag = await tagOf(el);
  if (tag === 'input:file') return call(el.setInputFiles(filePath, { timeout: ACTION_TIMEOUT_MS }), 'Upload');
  if (tag.startsWith('textarea:') || tag.startsWith('select:') || /^input:(|text|email|tel|number|url|search|password|date)$/.test(tag))
    throw new Error('this is a text field, not a CV upload field — use the file / Attach / Upload field');
  const chooser = page.waitForEvent('filechooser', { timeout: 8_000 }).catch(() => null);
  await click(el);
  const c = await chooser;
  if (c) return call(c.setFiles(filePath, { timeout: ACTION_TIMEOUT_MS }), 'Upload');
  await call(uploadFile(page, 'input[type=file]', filePath), 'Upload');
}

export interface ActionDeps {
  /** Replaces the password placeholder with the real password. */
  value(v: string): string;
  cvPath: string;
  jobUrl: string;
}

/** Plain description of an action for the history / logs (never shows the real password). */
export function describeAction(a: FormAction, fields: FormField[]): string {
  const f = 'id' in a && a.id ? fields.find((x) => x.id === a.id) : undefined;
  const on = f ? ` "${f.label || f.kind}"` : a.type === 'open_job' ? '' : ` ${'id' in a ? a.id : ''}`;
  switch (a.type) {
    case 'fill':
      return `fill${on} = "${f?.kind === 'password' ? '••••' : a.value}"`;
    case 'select':
      return `select${on} = "${a.value}"`;
    case 'check':
      return `${a.value ? 'tick' : 'untick'}${on}`;
    case 'upload_cv':
      return `upload the CV into${on}`;
    case 'open_job':
      return 'open the job advert again';
    default:
      return `${a.type}${on}`;
  }
}

/** Carries out one AI action on the page. Throws with a plain message when it cannot. */
export async function runAction(page: Page, a: FormAction, deps: ActionDeps): Promise<void> {
  if (a.type === 'open_job') {
    await withTimeout(page.goto(deps.jobUrl, { waitUntil: 'domcontentloaded', timeout: PAGE_LOAD_MS }), PAGE_LOAD_MS + 1_000, 'Open the job advert');
    return;
  }
  const { el, frame } = await find(page, a.id);
  switch (a.type) {
    case 'fill':
      return fill(page, el, deps.value(String(a.value ?? '')), frame);
    case 'select':
      return select(page, frame, el, String(a.value ?? ''));
    case 'check':
      return check(el, a.value !== false);
    case 'upload_cv':
      return upload(page, el, deps.cvPath);
    case 'choose':
    case 'click':
      return click(el);
  }
}

/** Waits for the page to react after the actions (navigation, new step, validation messages). */
export async function waitForPage(page: Page): Promise<void> {
  await sleep(1_500);
  await withTimeout(page.waitForLoadState('domcontentloaded', { timeout: PAGE_LOAD_MS }), PAGE_LOAD_MS + 1_000, 'Load').catch(() => undefined);
  await withTimeout(page.waitForLoadState('load', { timeout: PAGE_CALL_MS }), PAGE_CALL_MS + 1_000, 'Load').catch(() => undefined);
  await sleep(1_000);
}
