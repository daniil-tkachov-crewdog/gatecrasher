// What the user sees on the page: field outlines (green = script, amber = AI, red = needs you), the floating
// "Autofill with Gatecrasher" button and the result panel (top frame). Styles live in a shadow root, so pages can't
// restyle them.
import type { FrameResult } from '../messages';

const BRAND = '#6d5dfc';
export type Mark = 'script' | 'ai' | 'user';

let styled = false;
export function mark(el: HTMLElement, how: Mark, note?: string) {
  if (!styled) {
    const style = document.createElement('style');
    style.textContent = `
      [data-gc-fill="script"] { outline: 2px solid #22c55e !important; outline-offset: 1px !important; }
      [data-gc-fill="ai"] { outline: 2px solid #f59e0b !important; outline-offset: 1px !important; }
      [data-gc-fill="user"] { outline: 2px solid #ef4444 !important; outline-offset: 1px !important; }`;
    (document.head ?? document.documentElement).appendChild(style);
    styled = true;
  }
  // Radios / checkboxes are tiny: outline their group instead.
  const target = el.matches('input[type=radio], input[type=checkbox]') ? (el.closest<HTMLElement>('fieldset, [role=radiogroup], [role=group]') ?? el.parentElement ?? el) : el;
  target.setAttribute('data-gc-fill', how);
  // The page's own title is kept, so a second fill doesn't read our note as the field's label.
  if (!target.hasAttribute('data-gc-title')) target.setAttribute('data-gc-title', target.getAttribute('title') ?? '');
  target.setAttribute('title', note ? `Gatecrasher: ${note}` : (target.getAttribute('data-gc-title') ?? ''));
}

let host: { root: ShadowRoot; box: HTMLDivElement } | null = null;

function shell() {
  if (host) return host;
  const el = document.createElement('div');
  el.style.cssText = 'all: initial; position: fixed; right: 20px; bottom: 20px; z-index: 2147483647;';
  const root = el.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>
    * { box-sizing: border-box; font: 14px/1.4 system-ui, -apple-system, Segoe UI, sans-serif; }
    .box { display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
    button.go { background: ${BRAND}; color: #fff; border: 0; border-radius: 999px; padding: 12px 18px; font-weight: 600; cursor: pointer; box-shadow: 0 6px 20px rgba(0,0,0,.25); }
    button.go:disabled { opacity: .7; cursor: default; }
    .card { background: #fff; color: #1f2330; border-radius: 12px; padding: 14px 16px; width: 320px; max-height: 60vh; overflow: auto; box-shadow: 0 10px 30px rgba(0,0,0,.25); }
    .card h3 { margin: 0 0 6px; font-size: 15px; font-weight: 700; }
    .card ul { margin: 6px 0 0; padding-left: 18px; }
    .card li { margin: 2px 0; }
    .row { display: flex; gap: 10px; flex-wrap: wrap; margin: 4px 0; }
    .dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 4px; vertical-align: middle; }
    .x { float: right; background: none; border: 0; font-size: 18px; line-height: 1; cursor: pointer; color: #666; }
    a { color: ${BRAND}; }
  </style><div class="box"></div>`;
  document.documentElement.appendChild(el);
  host = { root, box: root.querySelector('.box') as HTMLDivElement };
  return host;
}

let button: HTMLButtonElement | null = null;
let buttonDismissed = false;

export function showButton(onClick: () => void) {
  if (button || buttonDismissed) return;
  const { box } = shell();
  button = document.createElement('button');
  button.className = 'go';
  button.textContent = '⚡ Autofill with Gatecrasher';
  button.title = 'Fill this application from your Gatecrasher answers and CV (Alt+Shift+F). Right-click to hide.';
  button.addEventListener('click', () => {
    button!.disabled = true;
    button!.textContent = 'Filling…';
    onClick();
  });
  button.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    button?.remove();
    button = null;
    buttonDismissed = true;
  });
  box.appendChild(button);
}

export function resetButton() {
  if (!button) return;
  button.disabled = false;
  button.textContent = '⚡ Autofill again';
}

function card(html: string, timeoutMs = 0) {
  const { box } = shell();
  box.querySelector('.card')?.remove();
  const c = document.createElement('div');
  c.className = 'card';
  c.innerHTML = `<button class="x" aria-label="Close">×</button>${html}`;
  c.querySelector('.x')!.addEventListener('click', () => c.remove());
  box.insertBefore(c, box.firstChild);
  if (timeoutMs) setTimeout(() => c.remove(), timeoutMs);
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

export function showNotice(text: string, link?: string) {
  card(`<h3>Gatecrasher</h3><div>${esc(text)}</div>${link ? `<div style="margin-top:8px"><a href="${esc(link)}" target="_blank" rel="noopener">Open Gatecrasher</a></div>` : ''}`, 15_000);
  resetButton();
}

// Results arrive from every frame of the page: collected for a moment, then shown together.
let pending: FrameResult[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

export function addResult(r: FrameResult) {
  pending.push(r);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    const all = pending;
    pending = [];
    timer = null;
    const sum = (k: 'script' | 'ai' | 'cv') => all.reduce((n, x) => n + x[k], 0);
    const needs = [...new Set(all.flatMap((x) => x.needYou))];
    const errors = [...new Set(all.map((x) => x.error).filter((e): e is string => !!e))];
    const filled = sum('script') + sum('ai') + sum('cv');
    if (!filled && !needs.length && !errors.length) {
      card('<h3>Nothing to fill</h3><div>No application form fields found on this page.</div>', 8_000);
      return resetButton();
    }
    card(`<h3>Form filled — check it, then click Apply</h3>
      <div class="row"><span><span class="dot" style="background:#22c55e"></span>${sum('script')} from your answers</span>
      <span><span class="dot" style="background:#f59e0b"></span>${sum('ai')} by AI</span>${sum('cv') ? `<span>📎 CV attached</span>` : ''}</div>
      ${errors.map((e) => `<div style="margin-top:6px;color:#b91c1c"><b>${esc(e)}</b></div>`).join('')}
      ${needs.length ? `<div style="margin-top:6px"><span class="dot" style="background:#ef4444"></span><b>${needs.length} need you:</b><ul>${needs.slice(0, 30).map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}`);
    resetButton();
  }, 1_200);
}
