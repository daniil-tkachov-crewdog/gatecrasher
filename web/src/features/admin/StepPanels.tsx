// Admin workflow step pop-up panels: Entry fields, Web search, Job verification settings and Scripts (view, edit, approve, save).
import { useEffect, useState } from 'react';
import { Button, EmptyState, Modal } from '@gatecrasher/design';
import { VERIFY_JOB_MATCH_PROMPT_PLACEHOLDERS, VERIFY_WORD_LISTS, WEB_SEARCH_PROMPT_PLACEHOLDERS, WEBSITE_NAVIGATE_PROMPT_PLACEHOLDERS, type VerifyStepSettings, type VerifyWordLists, type WebSearchStepSettings } from '@gatecrasher/scripts/contracts';
import { ModelSelect } from '../settings/components/common';
import { adminApi, type StepScript } from './adminApi';
import { AiPromptFields, BoardsEditor, Loading, NumberField, Placeholders, PromptArea, SaveRow, Section, Tick, WordsArea, boardUrlOk, useAiModels, useStep } from './StepForms';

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

/**
 * Web search step: the companies / agencies AI prompts, model, web search; the website search (AI prompt, limits, job
 * search field words, link removal words); the job boards.
 */
export function WebSearchSettings() {
  const s = useStep<WebSearchStepSettings>('webSearch');
  const ai = useAiModels();

  if (!s.value || !s.saved) return <Loading error={s.error} />;
  const value = s.value;
  const set = (p: Partial<WebSearchStepSettings>) => s.setValue({ ...value, ...p });
  const dirty = JSON.stringify(value) !== JSON.stringify(s.saved);
  const boardsOk = value.boards.every((b) => b.name.trim() && boardUrlOk(b.searchUrl));
  const prompt = (key: 'companiesPrompt' | 'agenciesPrompt', title: string, intro: string) => (
    <Section title={title} intro={intro}>
      <PromptArea value={value[key]} onChange={(v) => set({ [key]: v })} minRows={12} />
      <Placeholders list={WEB_SEARCH_PROMPT_PLACEHOLDERS} />
      <p className="gc-muted" style={{ margin: 0, fontSize: 12 }}>An unused or empty field becomes "any".</p>
    </Section>
  );

  return (
    <div className="gc-stack">
      {prompt('companiesPrompt', 'AI prompt: find companies', '"Where to look" = Companies. Sent once per run. Asks the AI for the companies, with their websites, hiring for this job now.')}
      {prompt('agenciesPrompt', 'AI prompt: find recruitment agencies', '"Where to look" = Recruitment agencies. Sent once per run. Asks the AI for the agencies, with their websites, that recruit for this kind of job.')}
      <ModelSelect value={value.model} onChange={(model) => set({ model })} models={ai.models} defaultModel={ai.defaultModel} />
      <ul className="admin-ticks">
        <Tick label="Web search" hint="lets the AI search the web for these calls (Gemini searches Google)" checked={value.webSearch} onChange={(webSearch) => set({ webSearch })} />
      </ul>

      <AiPromptFields
        title="Website search: AI prompt"
        intro="Sent once for every page the browser opens on a company's website: the whole page as clean text (no code or markup), every link and button numbered. The AI answers which links are matching job adverts and which links or buttons to click next. Web search is best left off: the AI only reads the page."
        value={value.navigate}
        onChange={(navigate) => set({ navigate })}
        placeholders={WEBSITE_NAVIGATE_PROMPT_PLACEHOLDERS}
        models={ai.models}
        defaultModel={ai.defaultModel}
      />
      <Section title="Website search: limits" intro="Each page opened or button clicked is one AI call.">
        <NumberField label="Most pages opened (or buttons clicked) per website" hint="The search also stops when the AI says it is done or nothing is left to click." value={value.maxSteps} min={1} max={60} onChange={(maxSteps) => set({ maxSteps })} />
        <NumberField label="Most characters of one page sent to the AI" hint="About 4 characters per token. A longer page is cut at this size." value={value.maxPageChars} min={5000} max={400000} onChange={(maxPageChars) => set({ maxPageChars })} />
      </Section>
      <Section title="Website search: job search field" intro="When a page has the website's own job search field, the script types the job title (and the location, if the form has a location field) and presses Enter. Once per website.">
        <ul className="admin-ticks">
          <Tick label="Use the website's job search field" checked={value.useSearchField} onChange={(useSearchField) => set({ useSearchField })} />
        </ul>
        <span>Job search field words</span>
        <p className="gc-muted" style={{ margin: 0, fontSize: 12 }}>A text field is the job search field when its placeholder, label, name or id contains one of these. On a careers page a plain "Search" field counts too. One per line.</p>
        <WordsArea value={value.searchFieldWords} onChange={(searchFieldWords) => set({ searchFieldWords })} rows={6} />
        <span>Location field words</span>
        <WordsArea value={value.locationFieldWords} onChange={(locationFieldWords) => set({ locationFieldWords })} rows={6} />
      </Section>
      <Section title="Website search: link removal words" intro="Noise: a link whose address contains any of these words is shown to the AI as plain text, not clickable. One per line.">
        <WordsArea value={value.removalWords} onChange={(removalWords) => set({ removalWords })} rows={12} />
      </Section>

      <BoardsEditor value={value.boards} onChange={(boards) => set({ boards })} />
      {!boardsOk && <p className="gc-alert gc-alert--danger">Every job board needs a name and a valid search URL.</p>}
      <SaveRow dirty={dirty} busy={s.busy || !boardsOk} error={s.error} onSave={() => void s.save(value)} onCancel={s.cancel} />
    </div>
  );
}

const toLines = (v: VerifyStepSettings): Record<keyof VerifyWordLists, string> =>
  Object.fromEntries(VERIFY_WORD_LISTS.map(({ key }) => [key, v[key].join('\n')])) as Record<keyof VerifyWordLists, string>;
const fromLines = (t: Record<keyof VerifyWordLists, string>): VerifyWordLists =>
  Object.fromEntries(VERIFY_WORD_LISTS.map(({ key }) => [key, [...new Set(t[key].split(/[\n,]/).map((w) => w.trim().toLowerCase()).filter(Boolean))]])) as unknown as VerifyWordLists;

/** Job verification step (both branches): the keyword lists the script looks for on each page, and the job match AI call. */
export function VerifySettings() {
  const [text, setText] = useState<Record<keyof VerifyWordLists, string> | null>(null);
  const [match, setMatch] = useState<VerifyStepSettings['match'] | null>(null);
  const [saved, setSaved] = useState<VerifyStepSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ai = useAiModels();
  const load = (v: VerifyStepSettings) => { setSaved(v); setText(toLines(v)); setMatch(v.match); };

  useEffect(() => {
    adminApi.stepSettings<VerifyStepSettings>('verify').then(load, (e) => setError(errText(e)));
  }, []);

  if (!text || !saved || !match) return error ? <p className="gc-alert gc-alert--danger">{error}</p> : <EmptyState>Loading…</EmptyState>;
  const next: VerifyStepSettings = { ...fromLines(text), match };
  const dirty = JSON.stringify(next) !== JSON.stringify(saved);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      load(await adminApi.saveStepSettings('verify', next));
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
        A page is kept when it loads, is a job advert, has an apply form, Apply button or apply email, and the AI says it is the job searched. The job title and location of the run are looked for too.
        Then the jobs to apply to are chosen by the user's Dashboard "Which jobs to apply to" option.
      </p>
      {VERIFY_WORD_LISTS.map(({ key, label, hint }) => (
        <div key={key} className="gc-stack" style={{ gap: 8 }}>
          <strong>{label} <span className="gc-muted" style={{ fontWeight: 400 }}>({next[key].length})</span></strong>
          <p className="gc-muted" style={{ margin: 0 }}>{hint}</p>
          <textarea className="admin-code__text admin-prompt" value={text[key]} onChange={(e) => setText({ ...text, [key]: e.target.value })} spellCheck={false} rows={10} />
        </div>
      ))}
      <AiPromptFields
        title="AI prompt: is it the job searched?"
        intro="Sent once for every page that passed the checks above (loads, is a job advert, has a way to apply): the advert's title and text. The AI answers whether it is the job searched, synonyms included. Not sent when no job title is searched. Web search is best left off: the AI only reads the advert."
        value={match}
        onChange={setMatch}
        placeholders={VERIFY_JOB_MATCH_PROMPT_PLACEHOLDERS}
        models={ai.models}
        defaultModel={ai.defaultModel}
      />
      {error && <p className="gc-alert gc-alert--danger">{error}</p>}
      <div className="gc-row">
        <Button variant="primary" onClick={() => void save()} disabled={!dirty || busy}>{busy ? 'Saving…' : 'Save'}</Button>
        {dirty && <Button onClick={() => load(saved)}>Cancel</Button>}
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
