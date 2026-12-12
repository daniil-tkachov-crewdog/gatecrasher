// Admin workflow step Settings panels for Database search, Filter, CV generation, Create an account, Fill the form,
// Apply and the job boards list. Each loads and saves one admin settings value (Admin → Workflow, every user's run).
import { useEffect, useState, type ReactNode } from 'react';
import { Button, EmptyState } from '@gatecrasher/design';
import {
  CANDIDATE_FIELD_OPTIONS,
  DB_FILTER_CRITERIA,
  FORM_FIELD_OPTIONS,
  JOB_TYPE_OPTIONS,
  PROMPT_PLACEHOLDERS,
  SENIORITY_OPTIONS,
  GEMINI_MODELS,
  WEB_SEARCH_MODELS,
  type AccountStepSettings,
  type AdminAiSettings,
  type AiPromptSettings,
  type ApplyStepSettings,
  type CvStepSettings,
  type DbFilterStepSettings,
  type DbSearchStepSettings,
  type FormStepSettings,
  type JobBoard,
} from '@gatecrasher/scripts/contracts';
import { ModelSelect } from '../settings/components/common';
import { adminApi } from './adminApi';

const errText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');

/** Loads a step's admin settings and keeps the edited copy, the saved copy, busy and error state. */
export function useStep<T>(step: string) {
  const [value, setValue] = useState<T | null>(null);
  const [saved, setSaved] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    adminApi.stepSettings<T>(step).then((v) => { setValue(v); setSaved(v); }, (e) => setError(errText(e)));
  }, [step]);
  const save = async (next: T) => {
    setBusy(true);
    setError(null);
    try {
      const v = await adminApi.saveStepSettings(step, next);
      setValue(v);
      setSaved(v);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  return { value, setValue, saved, busy, error, save, cancel: () => setValue(saved) };
}

/** Models from the last AI key check (Admin → Settings) and the admin default model. */
export function useAiModels() {
  const [models, setModels] = useState<string[]>([...WEB_SEARCH_MODELS, ...GEMINI_MODELS]);
  const [defaultModel, setDefaultModel] = useState('');
  useEffect(() => {
    adminApi.ai().then((a) => setModels(a.models), () => undefined);
    adminApi.stepSettings<AdminAiSettings>('ai').then((a) => setDefaultModel(a.model), () => undefined);
  }, []);
  return { models, defaultModel };
}

export function Loading({ error }: { error: string | null }) {
  return error ? <p className="gc-alert gc-alert--danger">{error}</p> : <EmptyState>Loading…</EmptyState>;
}

export function SaveRow({ dirty, busy, error, onSave, onCancel }: { dirty: boolean; busy: boolean; error: string | null; onSave: () => void; onCancel: () => void }) {
  return (
    <>
      {error && <p className="gc-alert gc-alert--danger">{error}</p>}
      <div className="gc-row">
        <Button variant="primary" onClick={onSave} disabled={!dirty || busy}>{busy ? 'Saving…' : 'Save'}</Button>
        {dirty && <Button onClick={onCancel}>Cancel</Button>}
      </div>
    </>
  );
}

export function Section({ title, intro, children }: { title: string; intro?: ReactNode; children?: ReactNode }) {
  return (
    <div className="gc-stack" style={{ gap: 8 }}>
      <strong>{title}</strong>
      {intro && <p className="gc-muted" style={{ margin: 0 }}>{intro}</p>}
      {children}
    </div>
  );
}

export function Tick({ label, hint, checked, onChange }: { label: string; hint?: string | undefined; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <li>
      <label>
        <input type="checkbox" checked={checked} onChange={() => onChange(!checked)} />
        <span>{label}{hint && <span className="gc-muted"> — {hint}</span>}</span>
      </label>
    </li>
  );
}

/** Round tick boxes for a Record<key, boolean>. */
function Ticks<K extends string>({ options, value, onChange }: { options: { value: K; label: string; hint?: string }[]; value: Record<K, boolean>; onChange: (v: Record<K, boolean>) => void }) {
  return (
    <ul className="admin-ticks">
      {options.map((o) => <Tick key={o.value} label={o.label} hint={o.hint} checked={value[o.value]} onChange={(c) => onChange({ ...value, [o.value]: c })} />)}
    </ul>
  );
}

export function Placeholders({ list }: { list: { key: string; from: string }[] | undefined }) {
  if (!list?.length) return null;
  return (
    <ul className="admin-placeholders">
      {list.map((p) => <li key={p.key}><code>{p.key}</code> <span className="gc-muted">{p.from}</span></li>)}
    </ul>
  );
}

export function PromptArea({ value, onChange, minRows = 8 }: { value: string; onChange: (v: string) => void; minRows?: number }) {
  return (
    <textarea
      className="admin-code__text admin-prompt"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      spellCheck={false}
      rows={Math.min(30, Math.max(minRows, value.split('\n').length + 1))}
    />
  );
}

export function NumberField({ label, hint, value, min, max, onChange }: { label: string; hint?: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="gc-field">
      <label>{label}</label>
      <input className="gc-input" type="number" min={min} max={max} value={value} onChange={(e) => onChange(Math.min(max, Math.max(min, Math.round(Number(e.target.value) || 0))))} />
      {hint && <span className="gc-hint">{hint}</span>}
    </div>
  );
}

const WEB_SEARCH_CHOICES = [
  { value: 'default', label: 'Admin default' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
] as const;

/** One AI call: prompt, placeholders, model and web search ('' / null = the admin defaults). */
export function AiPromptFields({ title, intro, value, onChange, placeholders, models, defaultModel }: {
  title: string;
  intro: string;
  value: AiPromptSettings;
  onChange: (v: AiPromptSettings) => void;
  placeholders: { key: string; from: string }[] | undefined;
  models: string[];
  defaultModel: string;
}) {
  const ws = value.webSearch === null ? 'default' : value.webSearch ? 'on' : 'off';
  return (
    <Section title={title} intro={intro}>
      <PromptArea value={value.prompt} onChange={(prompt) => onChange({ ...value, prompt })} minRows={12} />
      <Placeholders list={placeholders} />
      <div className="gc-row" style={{ gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div style={{ flex: 2, minWidth: 200 }}>
          <ModelSelect value={value.model} onChange={(model) => onChange({ ...value, model })} models={models} defaultModel={defaultModel} />
        </div>
        <div className="gc-field" style={{ flex: 1, minWidth: 160 }}>
          <label>Web search</label>
          <select className="gc-select" value={ws} onChange={(e) => onChange({ ...value, webSearch: e.target.value === 'default' ? null : e.target.value === 'on' })}>
            {WEB_SEARCH_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
      </div>
    </Section>
  );
}

const toWords = (t: string) => [...new Set(t.split(/[\n,]/).map((w) => w.trim().toLowerCase()).filter(Boolean))];

/** One word or phrase per line; parsed on every change, so the textarea keeps the typed text separately. */
export function WordsArea({ value, onChange, rows = 4 }: { value: string[]; onChange: (v: string[]) => void; rows?: number }) {
  const [text, setText] = useState(value.join('\n'));
  useEffect(() => {
    if (toWords(text).join('\n') !== value.join('\n')) setText(value.join('\n'));
    // Only re-sync when the value changes from outside (load, save, cancel).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <textarea
      className="admin-code__text admin-prompt"
      value={text}
      onChange={(e) => { setText(e.target.value); onChange(toWords(e.target.value)); }}
      spellCheck={false}
      rows={rows}
    />
  );
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// ---------- 2.2.1 Database search ----------
export function DbSearchSettings() {
  const s = useStep<DbSearchStepSettings>('dbSearch');
  if (!s.value) return <Loading error={s.error} />;
  const v = s.value;
  const set = (p: Partial<DbSearchStepSettings>) => s.setValue({ ...v, ...p });
  return (
    <div className="gc-stack">
      <p className="gc-muted" style={{ margin: 0 }}>Used by the Database search branch in every user's workflow.</p>
      <NumberField label="Skip entries not synced for more than (days)" hint="0 = use every entry, however old its job links are." value={v.maxAgeDays} min={0} max={3650} onChange={(maxAgeDays) => set({ maxAgeDays })} />
      <NumberField label="Most job links used per entry" hint="0 = all stored links." value={v.maxLinksPerEntry} min={0} max={100000} onChange={(maxLinksPerEntry) => set({ maxLinksPerEntry })} />
      <NumberField label="Pages downloaded at the same time" value={v.concurrency} min={1} max={20} onChange={(concurrency) => set({ concurrency })} />
      <NumberField label="Seconds to wait for each page" value={v.timeoutSec} min={5} max={120} onChange={(timeoutSec) => set({ timeoutSec })} />
      <SaveRow dirty={!same(v, s.saved)} busy={s.busy} error={s.error} onSave={() => void s.save(v)} onCancel={s.cancel} />
    </div>
  );
}

// ---------- 2.2.2 Filter out unsuitable jobs ----------
export function DbFilterSettings() {
  const s = useStep<DbFilterStepSettings>('dbFilter');
  if (!s.value) return <Loading error={s.error} />;
  const v = s.value;
  return (
    <div className="gc-stack">
      <Section title="A page must match" intro="Script only, no AI. A criterion the user left empty on the Dashboard is skipped.">
        <Ticks options={DB_FILTER_CRITERIA} value={v.match} onChange={(match) => s.setValue({ ...v, match })} />
      </Section>
      <Section title="Seniority words" intro="Words that name each seniority level in a job title. One per line.">
        {SENIORITY_OPTIONS.map((o) => (
          <div key={o.value} className="gc-stack" style={{ gap: 4 }}>
            <span>{o.label}</span>
            <WordsArea value={v.seniorityWords[o.value]} onChange={(w) => s.setValue({ ...v, seniorityWords: { ...v.seniorityWords, [o.value]: w } })} />
          </div>
        ))}
      </Section>
      <Section title="Job type words" intro="Words that name each job type in the advert text. One per line.">
        {JOB_TYPE_OPTIONS.map((o) => (
          <div key={o.value} className="gc-stack" style={{ gap: 4 }}>
            <span>{o.label}</span>
            <WordsArea value={v.jobTypeWords[o.value]} onChange={(w) => s.setValue({ ...v, jobTypeWords: { ...v.jobTypeWords, [o.value]: w } })} />
          </div>
        ))}
      </Section>
      <SaveRow dirty={!same(v, s.saved)} busy={s.busy} error={s.error} onSave={() => void s.save(v)} onCancel={s.cancel} />
    </div>
  );
}

// ---------- 3 CV generation ----------
export function CvSettings() {
  const s = useStep<CvStepSettings>('cv');
  const ai = useAiModels();
  if (!s.value) return <Loading error={s.error} />;
  const v = s.value;
  return (
    <div className="gc-stack">
      <Section title="Candidate's data" intro="CV tab fields sent to the AI (CV generation, form filling and cover letters).">
        <Ticks options={CANDIDATE_FIELD_OPTIONS} value={v.candidateFields} onChange={(candidateFields) => s.setValue({ ...v, candidateFields })} />
      </Section>
      <AiPromptFields
        title="AI prompt: customise the CV"
        intro="Sent once per job. The AI rewrites the CV for the job advert and must answer with the CV JSON format."
        value={v.customise}
        onChange={(customise) => s.setValue({ ...v, customise })}
        placeholders={PROMPT_PLACEHOLDERS.customise}
        {...ai}
      />
      <ul className="admin-ticks">
        <Tick label="Add a unique ID to the PDF file name" hint={'"Fullname-ID.pdf"'} checked={v.idGeneration} onChange={(idGeneration) => s.setValue({ ...v, idGeneration })} />
      </ul>
      <SaveRow dirty={!same(v, s.saved)} busy={s.busy} error={s.error} onSave={() => void s.save(v)} onCancel={s.cancel} />
    </div>
  );
}

const WAIT_OPTIONS = [60, 120, 180, 300, 600, 900];

// ---------- 4 Create an account ----------
export function AccountSettings() {
  const s = useStep<AccountStepSettings>('account');
  const ai = useAiModels();
  if (!s.value) return <Loading error={s.error} />;
  const v = s.value;
  const waits = WAIT_OPTIONS.includes(v.codeWaitSec) ? WAIT_OPTIONS : [...WAIT_OPTIONS, v.codeWaitSec].sort((a, b) => a - b);
  return (
    <div className="gc-stack">
      <ul className="admin-ticks">
        <Tick label="Create accounts automatically" hint="when a website puts a sign-up / log-in wall in front of the application" checked={v.enabled} onChange={(enabled) => s.setValue({ ...v, enabled })} />
      </ul>
      <div className="gc-field">
        <label>Wait for the verification email</label>
        <select className="gc-select" value={v.codeWaitSec} onChange={(e) => s.setValue({ ...v, codeWaitSec: Number(e.target.value) })}>
          {waits.map((w) => <option key={w} value={w}>{w % 60 ? `${w} seconds` : `${w / 60} minute${w === 60 ? '' : 's'}`}</option>)}
        </select>
      </div>
      <Section title="Account note" intro="Added to the form prompt while the app signs up or logs in. The user's email and password come from their Settings → Applications.">
        <PromptArea value={v.accountNote} onChange={(accountNote) => s.setValue({ ...v, accountNote })} />
        <Placeholders list={PROMPT_PLACEHOLDERS.accountNote} />
      </Section>
      <AiPromptFields
        title="AI prompt: read the verification email"
        intro="Finds the code or link in the new emails of the user's mailbox (Settings → Email Connector)."
        value={v.verifyEmail}
        onChange={(verifyEmail) => s.setValue({ ...v, verifyEmail })}
        placeholders={PROMPT_PLACEHOLDERS.verifyEmail}
        {...ai}
      />
      <SaveRow dirty={!same(v, s.saved)} busy={s.busy} error={s.error} onSave={() => void s.save(v)} onCancel={s.cancel} />
    </div>
  );
}

// ---------- 5 Fill the application form ----------
export function FormSettings() {
  const s = useStep<FormStepSettings>('form');
  const ai = useAiModels();
  if (!s.value) return <Loading error={s.error} />;
  const v = s.value;
  return (
    <div className="gc-stack">
      <Section title="Personal Information" intro="Fields of the user's Settings → Personal Information sent to the AI.">
        <Ticks options={FORM_FIELD_OPTIONS} value={v.formFields} onChange={(formFields) => s.setValue({ ...v, formFields })} />
      </Section>
      <AiPromptFields
        title="AI prompt: fill the form"
        intro="Sent once per page of the application. The AI answers with the actions to take (fill, tick, upload, click)."
        value={v.fill}
        onChange={(fill) => s.setValue({ ...v, fill })}
        placeholders={PROMPT_PLACEHOLDERS.fill}
        {...ai}
      />
      <Section title="App rules" intro="Added to every form prompt.">
        <PromptArea value={v.systemNote} onChange={(systemNote) => s.setValue({ ...v, systemNote })} />
      </Section>
      <Section title="Deep read note" intro="Added when the app is stuck on a page.">
        <PromptArea value={v.deepReadNote} onChange={(deepReadNote) => s.setValue({ ...v, deepReadNote })} />
        <Placeholders list={PROMPT_PLACEHOLDERS.deepReadNote} />
      </Section>
      <Section title="Job board note" intro="Added when the advert was found on a job board.">
        <PromptArea value={v.boardNote} onChange={(boardNote) => s.setValue({ ...v, boardNote })} minRows={4} />
        <Placeholders list={PROMPT_PLACEHOLDERS.boardNote} />
      </Section>
      <NumberField label="Most pages per application" value={v.maxPages} min={5} max={100} onChange={(maxPages) => s.setValue({ ...v, maxPages })} />
      <SaveRow dirty={!same(v, s.saved)} busy={s.busy} error={s.error} onSave={() => void s.save(v)} onCancel={s.cancel} />
    </div>
  );
}

// ---------- 6 Apply ----------
export function ApplySettingsPanel() {
  const s = useStep<ApplyStepSettings>('apply');
  const ai = useAiModels();
  if (!s.value) return <Loading error={s.error} />;
  const v = s.value;
  return (
    <div className="gc-stack">
      <ul className="admin-ticks">
        <Tick label="Apply by email when the advert asks for it" hint="sends the CV and a cover letter from the user's mailbox" checked={v.emailApply} onChange={(emailApply) => s.setValue({ ...v, emailApply })} />
      </ul>
      <AiPromptFields
        title="AI prompt: cover letter email"
        intro="Writes the email subject and body. The AI must answer with the same JSON format."
        value={v.coverLetter}
        onChange={(coverLetter) => s.setValue({ ...v, coverLetter })}
        placeholders={PROMPT_PLACEHOLDERS.coverLetter}
        {...ai}
      />
      <SaveRow dirty={!same(v, s.saved)} busy={s.busy} error={s.error} onSave={() => void s.save(v)} onCancel={s.cancel} />
    </div>
  );
}

// ---------- Job boards (inside 2.1.1 Web search) ----------
const newBoard = (): JobBoard => ({ id: `board-${Date.now().toString(36)}`, name: '', searchUrl: '', enabled: true, applyOnBoard: true, needsLogin: false, maxPages: 5 });

/** Validity of a board search URL: http(s) and contains {JOB_TITLE}. */
export const boardUrlOk = (u: string) => /^https?:\/\/[^\s]+$/i.test(u.trim()) && u.includes('{JOB_TITLE}');

export function BoardsEditor({ value, onChange }: { value: JobBoard[]; onChange: (v: JobBoard[]) => void }) {
  const set = (i: number, p: Partial<JobBoard>) => onChange(value.map((b, j) => (j === i ? { ...b, ...p } : b)));
  return (
    <Section title="Job boards" intro={'Searched when the user picks "Job boards" in "Where to look". One search results URL per board.'}>
      {value.map((b, i) => (
        <div key={b.id} className="gc-stack" style={{ gap: 8, padding: 12, border: '1px solid var(--border)', borderRadius: 'var(--r-md)' }}>
          <div className="gc-row" style={{ gap: 8, alignItems: 'flex-end' }}>
            <div className="gc-field" style={{ flex: 1 }}>
              <label>Name</label>
              <input className="gc-input" value={b.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="Board name" />
            </div>
            <div style={{ width: 120 }}>
              <NumberField label="Result pages" value={b.maxPages} min={1} max={50} onChange={(maxPages) => set(i, { maxPages })} />
            </div>
            <Button onClick={() => onChange(value.filter((_, j) => j !== i))}>Remove</Button>
          </div>
          <div className="gc-field">
            <label>Search results URL</label>
            <input className="gc-input" value={b.searchUrl} onChange={(e) => set(i, { searchUrl: e.target.value })} placeholder="https://www.example.com/jobs?q={JOB_TITLE}&l={LOCATION}" spellCheck={false} />
            {b.searchUrl && !boardUrlOk(b.searchUrl) && <span className="gc-error-text">Must start with http(s):// and contain {'{JOB_TITLE}'}.</span>}
          </div>
          <ul className="admin-ticks">
            <Tick label="Enabled" checked={b.enabled} onChange={(enabled) => set(i, { enabled })} />
            <Tick label="Apply on the board" hint="when the board has its own apply form; otherwise the app follows the advert to the employer's site" checked={b.applyOnBoard} onChange={(applyOnBoard) => set(i, { applyOnBoard })} />
            <Tick label="Needs login" hint="the run asks the user to log in in the Browser tab first" checked={b.needsLogin} onChange={(needsLogin) => set(i, { needsLogin })} />
          </ul>
        </div>
      ))}
      <div><Button onClick={() => onChange([...value, newBoard()])}>Add a job board</Button></div>
      <Placeholders list={PROMPT_PLACEHOLDERS.boardUrl} />
      <p className="gc-muted" style={{ margin: 0, fontSize: 12 }}>Values are URL-encoded; an unused or empty field becomes empty.</p>
    </Section>
  );
}
