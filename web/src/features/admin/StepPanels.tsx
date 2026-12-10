// Admin workflow step pop-up panels: Settings (tick list of fields) and Scripts (view, edit, approve, save).
import { useEffect, useState } from 'react';
import { Button, EmptyState, Modal } from '@gatecrasher/design';
import { VERIFY_WORD_LISTS, WEB_SEARCH_MODELS, WEB_SEARCH_PROMPT_PLACEHOLDERS, type VerifyStepSettings, type WebSearchStepSettings } from '@gatecrasher/scripts/contracts';
import { ModelSelect } from '../settings/components/common';
import { adminApi, type StepScript } from './adminApi';

const errText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');

/** Round tick boxes, one per field, all on by default. Saves to the step's admin settings. */
export function FieldsSettings<K extends string>({ step, intro, options }: { step: string; intro: string; options: { value: K; label: string }[] }) {
  const [value, setValue] = useState<Record<K, boolean> | null>(null);
  const [saved, setSaved] = useState<Record<K, boolean> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi.stepSettings<Record<K, boolean>>(step).then((v) => { setValue(v); setSaved(v); }, (e) => setError(errText(e)));
  }, [step]);

  if (!value) return error ? <p className="gc-alert gc-alert--danger">{error}</p> : <EmptyState>Loading…</EmptyState>;
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const v = await adminApi.saveStepSettings(step, value);
      setValue(v);
      setSaved(v);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gc-stack">
      <p className="gc-muted" style={{ margin: 0 }}>{intro}</p>
      <ul className="admin-ticks">
        {options.map((o) => (
          <li key={o.value}>
            <label>
              <input type="checkbox" checked={value[o.value]} onChange={() => setValue({ ...value, [o.value]: !value[o.value] })} />
              <span>{o.label}</span>
            </label>
          </li>
        ))}
      </ul>
      {error && <p className="gc-alert gc-alert--danger">{error}</p>}
      <div className="gc-row">
        <Button variant="primary" onClick={() => void save()} disabled={!dirty || busy}>{busy ? 'Saving…' : 'Save'}</Button>
        {dirty && <Button onClick={() => setValue(saved)}>Cancel</Button>}
      </div>
    </div>
  );
}

/** Web search step: the companies AI prompt and the "Web search" tick box (on by default). */
export function WebSearchSettings() {
  const [value, setValue] = useState<WebSearchStepSettings | null>(null);
  const [saved, setSaved] = useState<WebSearchStepSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [words, setWords] = useState('');

  useEffect(() => {
    adminApi.stepSettings<WebSearchStepSettings>('webSearch').then((v) => { setValue(v); setSaved(v); setWords(v.removalWords.join('\n')); }, (e) => setError(errText(e)));
  }, []);

  if (!value) return error ? <p className="gc-alert gc-alert--danger">{error}</p> : <EmptyState>Loading…</EmptyState>;
  const parsedWords = [...new Set(words.split(/[\n,]/).map((w) => w.trim().toLowerCase()).filter(Boolean))];
  const next = { ...value, removalWords: parsedWords };
  const dirty = JSON.stringify(next) !== JSON.stringify(saved);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const v = await adminApi.saveStepSettings('webSearch', next);
      setValue(v);
      setSaved(v);
      setWords(v.removalWords.join('\n'));
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gc-stack">
      <div className="gc-stack" style={{ gap: 8 }}>
        <strong>AI prompt: find companies</strong>
        <p className="gc-muted" style={{ margin: 0 }}>Sent once per run. Asks the AI for the companies, with their websites, most likely to hire the candidate. Used in every user's workflow.</p>
        <textarea
          className="admin-code__text admin-prompt"
          value={value.companiesPrompt}
          onChange={(e) => setValue({ ...value, companiesPrompt: e.target.value })}
          spellCheck={false}
          rows={Math.min(30, Math.max(12, value.companiesPrompt.split('\n').length + 1))}
        />
        <ul className="admin-placeholders">
          {WEB_SEARCH_PROMPT_PLACEHOLDERS.map((p) => (
            <li key={p.key}><code>{p.key}</code> <span className="gc-muted">{p.from}</span></li>
          ))}
        </ul>
        <p className="gc-muted" style={{ margin: 0, fontSize: 12 }}>An unused or empty field becomes "any".</p>
      </div>
      <ModelSelect value={value.model} onChange={(model) => setValue({ ...value, model })} models={WEB_SEARCH_MODELS} defaultModel="" />
      <ul className="admin-ticks">
        <li>
          <label>
            <input type="checkbox" checked={value.webSearch} onChange={() => setValue({ ...value, webSearch: !value.webSearch })} />
            <span>Web search <span className="gc-muted">— lets ChatGPT search the web for this call</span></span>
          </label>
        </li>
      </ul>
      <div className="gc-stack" style={{ gap: 8 }}>
        <strong>Website scan: link removal words</strong>
        <p className="gc-muted" style={{ margin: 0 }}>A link is removed when its address contains any of these words. One per line.</p>
        <textarea
          className="admin-code__text admin-prompt"
          value={words}
          onChange={(e) => setWords(e.target.value)}
          spellCheck={false}
          rows={12}
        />
      </div>
      {error && <p className="gc-alert gc-alert--danger">{error}</p>}
      <div className="gc-row">
        <Button variant="primary" onClick={() => void save()} disabled={!dirty || busy}>{busy ? 'Saving…' : 'Save'}</Button>
        {dirty && <Button onClick={() => { setValue(saved); setWords(saved!.removalWords.join('\n')); }}>Cancel</Button>}
      </div>
    </div>
  );
}

const toLines = (v: VerifyStepSettings): Record<keyof VerifyStepSettings, string> =>
  Object.fromEntries(VERIFY_WORD_LISTS.map(({ key }) => [key, v[key].join('\n')])) as Record<keyof VerifyStepSettings, string>;
const fromLines = (t: Record<keyof VerifyStepSettings, string>): VerifyStepSettings =>
  Object.fromEntries(VERIFY_WORD_LISTS.map(({ key }) => [key, [...new Set(t[key].split(/[\n,]/).map((w) => w.trim().toLowerCase()).filter(Boolean))]])) as unknown as VerifyStepSettings;

/** Job verification step (both branches): the keyword lists the script looks for on each page. */
export function VerifySettings() {
  const [text, setText] = useState<Record<keyof VerifyStepSettings, string> | null>(null);
  const [saved, setSaved] = useState<VerifyStepSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi.stepSettings<VerifyStepSettings>('verify').then((v) => { setSaved(v); setText(toLines(v)); }, (e) => setError(errText(e)));
  }, []);

  if (!text || !saved) return error ? <p className="gc-alert gc-alert--danger">{error}</p> : <EmptyState>Loading…</EmptyState>;
  const next = fromLines(text);
  const dirty = JSON.stringify(next) !== JSON.stringify(saved);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const v = await adminApi.saveStepSettings('verify', next);
      setSaved(v);
      setText(toLines(v));
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gc-stack">
      <p className="gc-muted" style={{ margin: 0 }}>
        Used by both Job verification steps (Web search and Database search), in every user's workflow. One word or phrase per line, any letter case.
        A page is kept when it loads, is a job advert and has an apply form, Apply button or apply email. The job title and location of the run are looked for too.
      </p>
      {VERIFY_WORD_LISTS.map(({ key, label, hint }) => (
        <div key={key} className="gc-stack" style={{ gap: 8 }}>
          <strong>{label} <span className="gc-muted" style={{ fontWeight: 400 }}>({next[key].length})</span></strong>
          <p className="gc-muted" style={{ margin: 0 }}>{hint}</p>
          <textarea className="admin-code__text admin-prompt" value={text[key]} onChange={(e) => setText({ ...text, [key]: e.target.value })} spellCheck={false} rows={10} />
        </div>
      ))}
      {error && <p className="gc-alert gc-alert--danger">{error}</p>}
      <div className="gc-row">
        <Button variant="primary" onClick={() => void save()} disabled={!dirty || busy}>{busy ? 'Saving…' : 'Save'}</Button>
        {dirty && <Button onClick={() => setText(toLines(saved))}>Cancel</Button>}
      </div>
    </div>
  );
}

/** The backend code the step runs. Read-only until Edit; Save asks for approval first. */
export function ScriptsPanel({ step }: { step: string }) {
  const [scripts, setScripts] = useState<StepScript[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    adminApi.stepScripts(step).then(setScripts, (e) => setError(errText(e)));
  }, [step]);
  if (!scripts) return error ? <p className="gc-alert gc-alert--danger">{error}</p> : <EmptyState>Loading…</EmptyState>;
  if (!scripts.length) return <EmptyState>No scripts.</EmptyState>;
  return (
    <div className="gc-stack">
      {scripts.map((s) => <ScriptEditor key={s.path} step={step} script={s} onSaved={setScripts} />)}
    </div>
  );
}

function ScriptEditor({ step, script, onSaved }: { step: string; script: StepScript; onSaved: (s: StepScript[]) => void }) {
  const current = script.saved?.code ?? script.original;
  const [editing, setEditing] = useState(false);
  const [code, setCode] = useState(current);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cancel = () => { setCode(current); setEditing(false); setError(null); };
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      onSaved(await adminApi.saveStepScript(step, script.path, code));
      setEditing(false);
      setConfirm(false);
    } catch (e) {
      setError(errText(e));
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-code">
      <div className="admin-code__head">
        <div style={{ minWidth: 0 }}>
          <div className="admin-code__path" title={script.path}>{script.path}</div>
          <div className="admin-code__meta">{script.saved ? `Edited ${new Date(script.saved.savedAt).toLocaleString()}` : 'Original'}</div>
        </div>
        <div className="gc-row">
          {editing ? (
            <>
              <Button onClick={cancel} disabled={busy}>Cancel</Button>
              <Button variant="primary" onClick={() => setConfirm(true)} disabled={busy || code === current}>Save</Button>
            </>
          ) : (
            <Button onClick={() => setEditing(true)}>Edit</Button>
          )}
        </div>
      </div>
      <textarea
        className="admin-code__text"
        value={editing ? code : current}
        readOnly={!editing}
        onChange={(e) => setCode(e.target.value)}
        spellCheck={false}
        rows={Math.min(30, Math.max(10, current.split('\n').length))}
      />
      {error && <p className="gc-alert gc-alert--danger">{error}</p>}
      {confirm && (
        <Modal title="Approve the edit" onClose={() => setConfirm(false)}>
          <div className="gc-stack">
            <p style={{ margin: 0 }}>Save your changes to <strong>{script.path}</strong>?</p>
            <p className="gc-muted" style={{ margin: 0 }}>{changedLines(current, code)} line(s) changed.</p>
            <div className="gc-row">
              <Button variant="primary" onClick={() => void save()} disabled={busy}>{busy ? 'Saving…' : 'Approve and save'}</Button>
              <Button onClick={() => setConfirm(false)} disabled={busy}>Back to editing</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function changedLines(a: string, b: string): number {
  const x = a.split('\n');
  const y = b.split('\n');
  let n = Math.abs(x.length - y.length);
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) n++;
  return n;
}
