// Reads the form controls of this frame (open shadow roots included) into FormFieldInfo. Radio buttons and same-name
// checkboxes become one field with options. Ported from READ_FIELDS_JS (scripts/src/application/functions/form-page.ts).
import { cleanLabel, type FieldKind, type FormFieldInfo } from '@gatecrasher/scripts/extension';

export interface ReadField {
  info: FormFieldInfo;
  /** The control (the first radio / checkbox of a group). */
  el: HTMLElement;
  /** Radio / checkbox group members, matching info.options by index. */
  members: HTMLElement[];
}

const MAX_FIELDS = 200;
// Some sites put raw HTML in label text ("Salary?<a style=…>*</a>"): tags are dropped.
// Attribute junk ("false", "null") is no label.
const txt = (s: unknown) => {
  const t = String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return /^(true|false|null|undefined|NaN)$/i.test(t) ? '' : t;
};

/** The page's own title of a control (not the note Gatecrasher put there on an earlier fill). */
const titleOf = (el: HTMLElement) => (el.hasAttribute('data-gc-title') ? el.getAttribute('data-gc-title') : el.getAttribute('title')) ?? '';

/** Every element matching sel, inside open shadow roots too. */
export function deepAll<T extends Element = HTMLElement>(sel: string, root: Document | ShadowRoot = document): T[] {
  const out: T[] = [];
  const walk = (r: Document | ShadowRoot) => {
    out.push(...(r.querySelectorAll(sel) as unknown as T[]));
    for (const el of r.querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot);
  };
  walk(root);
  return out;
}

export function visible(el: Element): boolean {
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
}

function byId(el: Element, id: string): HTMLElement | null {
  const root = el.getRootNode() as Document | ShadowRoot;
  return (root.getElementById?.(id) as HTMLElement | null) ?? document.getElementById(id);
}

function labelFor(el: HTMLElement): HTMLElement | null {
  if (el.id) {
    try {
      const l = (el.getRootNode() as Document | ShadowRoot).querySelector<HTMLElement>(`label[for="${CSS.escape(el.id)}"]`);
      if (l) return l;
    } catch {
      /* invalid id */
    }
  }
  return el.closest('label');
}

/** Joins label parts, dropping repeats ("Salary* Salary" → "Salary*"): a part inside another part is left out. */
function dedupe(parts: string[]): string {
  const clean = parts.map(txt).filter(Boolean);
  const key = (p: string) => p.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const kept: string[] = [];
  for (const p of clean) {
    const k = key(p);
    if (!k) continue;
    if (kept.some((q) => key(q).includes(k))) continue;
    for (let i = kept.length - 1; i >= 0; i--) if (k.includes(key(kept[i]!))) kept.splice(i, 1);
    kept.push(p);
  }
  return kept.join(' ');
}

/** The question of a control: aria-labelledby, <label>, aria-label, placeholder, title, then nearby short text. */
export function labelOf(el: HTMLElement, own = true): string {
  const parts: string[] = [];
  const lb = el.getAttribute('aria-labelledby');
  if (lb) parts.push(lb.split(/\s+/).map((id) => byId(el, id)?.innerText ?? '').join(' '));
  if (own) {
    const l = labelFor(el);
    if (l) parts.push(l.innerText);
  }
  parts.push(el.getAttribute('aria-label') ?? '', titleOf(el));
  if (!txt(parts.join(' '))) {
    let p = el.parentElement;
    for (let i = 0; i < 4 && p; i++, p = p.parentElement) {
      const t = txt(p.innerText);
      if (t && t.length < 250) {
        parts.push(t);
        break;
      }
    }
  }
  const label = cleanLabel(dedupe(parts));
  // "Select an option" / nothing: the question is the text just before the control.
  return (PLACEHOLDER_LABEL.test(label) || !label ? nearbyText(el) || label : label).slice(0, 300);
}

/** A placeholder, not a question: "Select an option", "Select...", "Choose one". */
const PLACEHOLDER_LABEL = /^(please )?(select|choose|pick)( (an?|one|option|an option|from the list|from list|\.+|…))*[.…]*$/i;

/** The closest short text before the control (a sibling of it or of one of its parents). */
function nearbyText(el: HTMLElement): string {
  let node: Element | null = el;
  for (let level = 0; level < 5 && node; level++, node = node.parentElement) {
    for (let sib = node.previousElementSibling; sib; sib = sib.previousElementSibling) {
      const t = cleanLabel(txt((sib as HTMLElement).innerText));
      if (t && t.length < 250 && !PLACEHOLDER_LABEL.test(t)) return t;
    }
  }
  return '';
}

/** The question of a radio / checkbox group: legend, radiogroup label, or the text just above the first option. */
function groupLabel(members: HTMLElement[]): string {
  const first = members[0]!;
  const group = first.closest<HTMLElement>('fieldset, [role=radiogroup], [role=group]');
  if (group) {
    const legend = group.querySelector('legend');
    const l = txt(legend?.innerText) || labelOf(group, false);
    if (l) return l.slice(0, 300);
  }
  // Walk up until the container holds every member, then take its text before the options.
  let c: HTMLElement | null = first.parentElement;
  while (c && !members.every((m) => c!.contains(m))) c = c.parentElement;
  for (let i = 0; c && i < 3; i++, c = c.parentElement) {
    const optionText = new Set(members.map((m) => txt(labelFor(m)?.innerText ?? m.getAttribute('aria-label'))));
    const lines = c.innerText.split('\n').map(txt).filter((l) => l && !optionText.has(l));
    if (lines.length) return lines[0]!.slice(0, 300);
  }
  return '';
}

const optionLabel = (el: HTMLElement) => txt(labelFor(el)?.innerText || el.getAttribute('aria-label') || el.innerText || (el as HTMLInputElement).value).slice(0, 200);
const isPlaceholder = (o: HTMLOptionElement, i: number) => o.value === '' || (i === 0 && /^(select|choose|please|--|—|-)/i.test(txt(o.text)));

function kindOf(el: HTMLElement): FieldKind | null {
  const tag = el.tagName.toLowerCase();
  const role = el.getAttribute('role');
  if (tag === 'select') return 'select';
  if (tag === 'textarea') return 'textarea';
  if (tag === 'input') {
    const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
    if (['hidden', 'submit', 'button', 'reset', 'image', 'password', 'search', 'range', 'color'].includes(type)) return null;
    if (type === 'radio' || type === 'checkbox' || type === 'file' || type === 'email' || type === 'tel' || type === 'url' || type === 'number' || type === 'date') return type;
    if (role === 'combobox' || el.getAttribute('aria-autocomplete') === 'list') return 'combobox';
    return 'text';
  }
  if (role === 'combobox' || (tag === 'button' && el.getAttribute('aria-haspopup') === 'listbox')) return 'combobox';
  if (el.isContentEditable || role === 'textbox') return 'textarea';
  return null;
}

const CONTROLS = 'input, textarea, select, [contenteditable="true"], [role=textbox], [role=combobox], button[aria-haspopup=listbox]';

/** Marks each field with data-gc-id ("g1"…) and returns them. */
export function readFields(): ReadField[] {
  for (const el of deepAll('[data-gc-id]')) el.removeAttribute('data-gc-id');
  const out: ReadField[] = [];
  const groups = new Map<string, HTMLInputElement[]>();
  let n = 0;
  const add = (el: HTMLElement, info: Omit<FormFieldInfo, 'id'>, members: HTMLElement[] = []) => {
    const id = `g${++n}`;
    el.setAttribute('data-gc-id', id);
    out.push({ info: { id, ...info }, el, members });
  };

  for (const el of deepAll(CONTROLS)) {
    if (out.length >= MAX_FIELDS) break;
    const kind = kindOf(el);
    if (!kind) continue;
    // A combobox's own text input inside a [role=combobox] wrapper is read once, as the wrapper's input.
    if (el.getAttribute('role') === 'combobox' && el.tagName !== 'INPUT' && el.querySelector('input')) continue;
    const input = el as HTMLInputElement;
    if (input.disabled || el.getAttribute('aria-disabled') === 'true' || input.readOnly) continue;
    if (kind === 'radio' || kind === 'checkbox') {
      const lab = labelFor(el);
      if (!visible(el) && !(lab && visible(lab))) continue;
      const key = `${kind}|${input.form ? 'f' : ''}|${input.name || `#${groups.size}`}`;
      const list = groups.get(key) ?? [];
      list.push(input);
      groups.set(key, list);
      continue;
    }
    if (kind !== 'file' && !visible(el)) continue;
    const required = input.required || el.getAttribute('aria-required') === 'true';
    const hint = txt(`${input.name ?? ''} ${el.id} ${el.getAttribute('data-automation-id') ?? ''} ${kind === 'file' ? (input.accept ?? '') : ''}`);
    const base = { kind, label: labelOf(el), hint, placeholder: txt(el.getAttribute('placeholder')), autocomplete: txt(el.getAttribute('autocomplete')), required };
    if (kind === 'select') {
      const s = el as HTMLSelectElement;
      const opts = [...s.options];
      const selected = s.selectedIndex >= 0 ? opts[s.selectedIndex] : undefined;
      add(el, { ...base, options: opts.filter((o, i) => !isPlaceholder(o, i) && !o.disabled).map((o) => txt(o.text)).slice(0, 300), value: selected && !isPlaceholder(selected, s.selectedIndex) ? txt(selected.text) : '' });
    } else if (kind === 'file') {
      add(el, { ...base, options: [], value: input.files?.length ? input.files[0]!.name : '' });
    } else if (kind === 'combobox' && el.tagName !== 'INPUT') {
      const shown = txt(el.innerText);
      add(el, { ...base, options: [], value: /^(select|choose|please|--)/i.test(shown) ? '' : shown });
    } else {
      add(el, { ...base, options: [], value: el.isContentEditable ? txt(el.innerText) : input.value });
    }
  }

  for (const [key, members] of groups) {
    if (out.length >= MAX_FIELDS) break;
    const kind: FieldKind = key.startsWith('radio') ? 'radio' : 'checkbox';
    const single = members.length === 1;
    const first = members[0]!;
    const label = single ? optionLabel(first) || labelOf(first) : groupLabel(members);
    const checked = members.filter((m) => m.checked);
    add(
      first,
      {
        kind,
        label,
        hint: txt(`${first.name} ${first.id}`),
        placeholder: '',
        autocomplete: '',
        required: members.some((m) => m.required),
        options: single && kind === 'checkbox' ? [] : members.map(optionLabel),
        value: kind === 'radio' ? (checked[0] ? optionLabel(checked[0]) : '') : '',
      },
      members,
    );
  }

  // ARIA radio groups (custom components without <input type=radio>).
  for (const group of deepAll('[role=radiogroup]')) {
    if (out.length >= MAX_FIELDS || group.querySelector('input[type=radio]') || !visible(group)) continue;
    const members = [...group.querySelectorAll<HTMLElement>('[role=radio]')];
    if (!members.length) continue;
    const picked = members.find((m) => m.getAttribute('aria-checked') === 'true');
    add(group, { kind: 'radio', label: labelOf(group, false) || groupLabel(members), hint: group.id, placeholder: '', autocomplete: '', required: group.getAttribute('aria-required') === 'true', options: members.map(optionLabel), value: picked ? optionLabel(picked) : '' }, members);
  }
  // Page order (groups were added last): "If yes, please provide details" must follow its question.
  return out.sort((a, b) => (a.el === b.el ? 0 : a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
}

/** This frame's text (job advert + form), for the AI. */
export function pageText(): string {
  const parts = [document.title, document.body?.innerText ?? ''];
  return parts.join('\n').slice(0, 20_000);
}
