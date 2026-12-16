// Puts values into form controls so the page's framework (React, Vue, Angular…) sees them: the native value setter
// plus bubbling input / change events; clicks for radios and checkboxes; DataTransfer for the CV file.
import { normalize, pickOption } from '@gatecrasher/scripts/extension';
import type { CvFile } from '../messages';
import { deepAll, visible, type ReadField } from './read';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function nativeSet(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
}

function fire(el: Element, ...types: string[]) {
  for (const t of types) el.dispatchEvent(t === 'input' ? new InputEvent('input', { bubbles: true, composed: true }) : new Event(t, { bubbles: true, composed: true }));
}

function setText(el: HTMLElement, value: string) {
  el.focus();
  if (el.isContentEditable) {
    el.textContent = value;
    fire(el, 'input');
  } else {
    nativeSet(el as HTMLInputElement, value);
    fire(el, 'input', 'change');
  }
  el.dispatchEvent(new FocusEvent('blur', { bubbles: false }));
  fire(el, 'focusout');
}

function click(el: HTMLElement) {
  for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) el.dispatchEvent(new MouseEvent(t, { bubbles: true, composed: true, cancelable: true }));
  el.click();
}

/** Visible list options of an open dropdown (anywhere in the frame). */
const openOptions = () =>
  deepAll('[role=option], [role=listbox] li, [role=menuitem], [id*="-option-"], [data-automation-id=promptOption]')
    .filter(visible)
    .filter((o) => (o.innerText || o.getAttribute('aria-label') || '').trim());

const optionText = (o: HTMLElement) => (o.innerText || o.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();

function closeDropdown(el: HTMLElement) {
  for (const target of [el, document.activeElement ?? el, document.body]) {
    target?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, composed: true }));
  }
  if (el.tagName === 'INPUT') (el as HTMLInputElement).blur();
}

/**
 * The options of a custom dropdown (they exist only while it is open): opens it, reads the list, closes it.
 * Typing nothing keeps an autocomplete field empty.
 */
export async function readDropdownOptions(f: ReadField): Promise<string[]> {
  const el = f.el;
  const before = new Set(openOptions());
  try {
    el.focus();
    click(el);
    if (el.tagName === 'INPUT') el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, bubbles: true, composed: true }));
    for (let i = 0; i < 6; i++) {
      await sleep(200);
      const opts = openOptions().filter((o) => !before.has(o));
      if (opts.length) return [...new Set(opts.map(optionText))].filter((t) => !/^(select|choose|please select|no options)/i.test(t)).slice(0, 200);
    }
    return [];
  } finally {
    closeDropdown(el);
    await sleep(100);
  }
}

async function fillCombobox(f: ReadField, value: string): Promise<boolean> {
  const el = f.el;
  if (el.tagName === 'INPUT') setText(el, value);
  else click(el);
  for (let i = 0; i < 6; i++) {
    await sleep(250);
    const opts = openOptions();
    if (!opts.length) continue;
    const texts = opts.map(optionText);
    const pick = pickOption(texts, value);
    if (!pick) return false;
    click(opts[texts.indexOf(pick)]!);
    return true;
  }
  // A plain autocomplete input without a list: the typed text stays.
  return el.tagName === 'INPUT';
}

/** Fills one field with a value the planner or the AI chose. Returns false when it could not. */
export async function fillField(f: ReadField, value: string): Promise<boolean> {
  const { kind } = f.info;
  const el = f.el;
  try {
    switch (kind) {
      case 'select': {
        const s = el as HTMLSelectElement;
        const opt = [...s.options].find((o) => normalize(o.text) === normalize(value));
        if (!opt) return false;
        s.focus();
        nativeSet(s, opt.value);
        fire(s, 'input', 'change');
        return true;
      }
      case 'radio':
      case 'checkbox': {
        if (kind === 'checkbox' && !f.info.options.length) {
          const want = value === 'true';
          if ((el as HTMLInputElement).checked !== want) click(el);
          return true;
        }
        const i = f.info.options.findIndex((o) => normalize(o) === normalize(value));
        const member = f.members[i];
        if (!member) return false;
        const on = (member as HTMLInputElement).checked || member.getAttribute('aria-checked') === 'true';
        if (!on) click(member);
        return true;
      }
      case 'combobox':
        return await fillCombobox(f, value);
      case 'date':
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
        setText(el, value);
        return true;
      case 'number': {
        const n = value.replace(/[^\d.]/g, '');
        if (!n) return false;
        setText(el, n);
        return true;
      }
      case 'file':
        return false;
      default:
        setText(el, value);
        return true;
    }
  } catch {
    return false;
  }
}

/** Puts the CV into a file input. */
export function attachCv(f: ReadField, cv: CvFile): boolean {
  const input = f.el as HTMLInputElement;
  try {
    const bytes = Uint8Array.from(atob(cv.base64), (c) => c.charCodeAt(0));
    const file = new File([bytes], cv.name, { type: cv.type });
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    fire(input, 'input', 'change');
    return true;
  } catch {
    return false;
  }
}
