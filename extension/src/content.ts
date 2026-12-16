// Content script, in every frame: auto-detects application forms (floating button in the top frame), fills the form
// when the icon / shortcut / button asks, and on the Gatecrasher site passes the sign-in hand-off to the background.
import { aiQuestion, detectScore, fieldTitle, matchKey, planFill, type AiField, type FillDecision } from '@gatecrasher/scripts/extension';
import { isError, type AiFieldAnswer, type ExtState, type FillData, type FrameResult, type Reply, type ToBackground, type ToContent } from './messages';
import { attachCv, fillField, readDropdownOptions } from './content/fill';
import { addResult, mark, showButton, showNotice } from './content/overlay';
import { deepAll, pageText, readFields, visible, type ReadField } from './content/read';

declare global {
  interface Window {
    __gatecrasher?: boolean;
  }
}

const bg = <T>(msg: ToBackground): Promise<Reply<T>> => chrome.runtime.sendMessage(msg).catch((e: unknown) => ({ error: e instanceof Error ? e.message : String(e) }));
const isTop = window === window.top;

// ── Gatecrasher site: sign-in hand-off ───────────────────────────────────────────────────────────────────────────────

function listenForConnect() {
  document.documentElement.dataset.gatecrasherExtension = '1';
  window.addEventListener('message', (e) => {
    const d = e.data as { source?: string; type?: string; tokenHash?: string; supabaseUrl?: string; publishableKey?: string; apiBase?: string } | null;
    if (e.source !== window || e.origin !== location.origin || d?.source !== 'gatecrasher-site' || d.type !== 'connect') return;
    void bg<{ ok: true }>({ type: 'connect', tokenHash: String(d.tokenHash), supabaseUrl: String(d.supabaseUrl), publishableKey: String(d.publishableKey), apiBase: String(d.apiBase) }).then((r) =>
      window.postMessage({ source: 'gatecrasher-extension', type: 'connected', ok: !isError(r), error: isError(r) ? r.error : undefined }, location.origin),
    );
  });
}

// ── auto-detect ─────────────────────────────────────────────────────────────────────────────────────────────────────

function watchForForm(config: NonNullable<ExtState['config']>) {
  let done = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let checks = 0;
  const check = () => {
    timer = null;
    if (done || ++checks > 30) return observer.disconnect();
    const fields = readFields();
    const keys = fields.map((f) => matchKey(f.info, config.synonyms));
    const buttons = deepAll('button, input[type=submit], [role=button]').filter(visible).map((b) => (b.innerText || (b as HTMLInputElement).value || '').trim()).filter(Boolean).slice(0, 50);
    const score = detectScore(
      {
        url: location.href,
        hasFileInput: fields.some((f) => f.info.kind === 'file'),
        hasEmail: keys.includes('email'),
        hasPhone: keys.includes('phone'),
        hasName: keys.some((k) => k === 'firstName' || k === 'lastName' || k === 'fullName'),
        hasLocation: keys.some((k) => k === 'city' || k === 'location' || k === 'postcode' || k === 'address' || k === 'country'),
        buttons,
        fieldCount: fields.length,
      },
      config.applyWords,
    );
    if (score >= config.detectThreshold) {
      done = true;
      observer.disconnect();
      void bg({ type: 'formDetected' });
    }
  };
  const schedule = () => {
    if (!timer && !done) timer = setTimeout(check, 1_000);
  };
  const observer = new MutationObserver(schedule);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  schedule();
}

// ── fill ────────────────────────────────────────────────────────────────────────────────────────────────────────────

let filling = false;
/** Most custom dropdowns opened to read their options. */
const MAX_DROPDOWNS = 25;

async function runFill() {
  if (filling) return;
  filling = true;
  const result: FrameResult = { script: 0, ai: 0, cv: 0, needYou: [] };
  try {
    const fields = readFields();
    if (!fields.length) return;
    watchSubmit();
    const data = await bg<FillData>({ type: 'fillData' });
    if (isError(data)) {
      result.error = data.error === 'not_connected' ? 'Connect the extension on the Gatecrasher Extension tab first.' : data.error;
      return void bg({ type: 'frameResult', result });
    }
    // Custom dropdowns list their options only while open: read them first, so the script and the AI can choose.
    let opened = 0;
    for (const f of fields) {
      if (f.info.kind !== 'combobox' || f.info.options.length || f.info.value || opened >= MAX_DROPDOWNS) continue;
      opened++;
      f.info.options = await readDropdownOptions(f);
    }
    const byId = new Map(fields.map((f) => [f.info.id, f]));
    const index = new Map(fields.map((f, i) => [f.info.id, i]));
    const infos = fields.map((f) => f.info);
    const plan = planFill(infos, data.profile, data.config);
    const needYou = (f: ReadField, reason: string) => {
      mark(f.el, 'user', reason);
      const title = fieldTitle(f.info) || 'Unnamed field';
      result.needYou.push(reason.startsWith('AI suggests') ? `${title} (${reason})` : title);
    };

    const toAi: FillDecision[] = [];
    for (const d of plan) {
      const f = byId.get(d.id)!;
      if (d.by === 'script') {
        if (await fillField(f, d.value)) {
          mark(f.el, 'script');
          result.script++;
        } else toAi.push({ id: d.id, by: 'ai' });
      } else if (d.by === 'cv') {
        if (data.cv && attachCv(f, data.cv)) {
          mark(f.el, 'script', 'Your CV');
          result.cv++;
        } else needYou(f, data.cv ? 'Attach your CV' : 'No CV uploaded on Gatecrasher: attach it yourself');
      } else if (d.by === 'user') needYou(f, d.reason);
      else if (d.by === 'ai') toAi.push(d);
    }

    if (toAi.length) {
      const aiFields: AiField[] = toAi.map((d) => {
        const f = byId.get(d.id)!.info;
        return { id: f.id, label: aiQuestion(infos, index.get(f.id)!), kind: f.kind, options: f.options, required: f.required };
      });
      const r = await bg<{ answers: AiFieldAnswer[] }>({ type: 'aiAnswer', fields: aiFields, pageText: pageText() });
      if (isError(r)) {
        result.error = `AI: ${r.error}`;
        for (const d of toAi) needYou(byId.get(d.id)!, 'Not filled');
      } else {
        for (const a of r.answers) {
          const f = byId.get(a.id);
          if (!f) continue;
          if (a.value && (await fillField(f, a.value))) {
            mark(f.el, 'ai', 'Written by AI: check it');
            result.ai++;
          } else needYou(f, a.value ? `AI suggests: ${a.value}` : a.askUser || 'Not filled');
        }
      }
    }
    await bg({ type: 'frameResult', result });
  } catch (e) {
    result.error = e instanceof Error ? e.message : String(e);
    await bg({ type: 'frameResult', result });
  } finally {
    filling = false;
  }
}

// ── submit: counts one application (the background ignores it unless this tab was filled) ─────────────────────────

/** Button words that send the application; "next" / "continue" / "save" steps of a multi-page form don't count. */
const SUBMIT_WORDS = /\b(submit|apply|send|finish|complete)\b/i;
const NOT_SUBMIT = /\b(next|continue|save|back|previous|cancel|upload|attach|sign in|log in|linkedin|indeed)\b/i;
let watchingSubmit = false;

function isSubmitButton(el: Element | null): boolean {
  const b = el?.closest<HTMLElement>('button, input[type=submit], [role=button], a');
  if (!b) return false;
  const text = (b.innerText || (b as HTMLInputElement).value || b.getAttribute('aria-label') || '').trim().slice(0, 80);
  return SUBMIT_WORDS.test(text) && !NOT_SUBMIT.test(text);
}

function watchSubmit() {
  if (watchingSubmit) return;
  watchingSubmit = true;
  const report = () => void bg({ type: 'submitted', url: location.href });
  document.addEventListener('click', (e) => {
    if (e.isTrusted && isSubmitButton(e.composedPath()[0] as Element)) report();
  }, true);
  document.addEventListener('submit', (e) => {
    const submitter = (e as SubmitEvent).submitter;
    if (e.isTrusted && (!submitter || isSubmitButton(submitter))) report();
  }, true);
}

// ── start ───────────────────────────────────────────────────────────────────────────────────────────────────────────

if (!window.__gatecrasher) {
  window.__gatecrasher = true;

  chrome.runtime.onMessage.addListener((msg: ToContent) => {
    if (msg.type === 'fill') void runFill();
    if (!isTop) return;
    if (msg.type === 'showButton') showButton(() => void bg({ type: 'fillTab' }));
    if (msg.type === 'showResult') addResult(msg.result);
    if (msg.type === 'notice') showNotice(msg.text, msg.link);
  });

  void bg<ExtState>({ type: 'state' }).then((s) => {
    if (isError(s)) return;
    if (s.isSite && isTop) listenForConnect();
    if (s.detect && s.config && !s.isSite) watchForForm(s.config);
  });
}
