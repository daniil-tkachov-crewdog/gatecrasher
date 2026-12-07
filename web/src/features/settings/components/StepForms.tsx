// Settings pop-up contents of the workflow steps. Each saves through the API and reports the stored value back.
// Ported from Job Spammer EntryDataSettings, CandidateDataSettings, FormFieldsSettings, PdfCvSettings,
// CreateAccountSettings, FilterSettings and TextSettingEditor.
import { useState } from 'react';
import { Switch, TextArea, TextField } from '@gatecrasher/design';
import {
  CANDIDATE_FIELD_OPTIONS,
  CV_RETENTION_OPTIONS,
  ENTRY_FIELD_OPTIONS,
  FORM_FIELD_OPTIONS,
  type AiCallSettings,
  type AiConnectorInfo,
  type AiModelSettings,
  type WorkflowTextSetting,
} from '@gatecrasher/scripts/contracts';
import { api, type WorkflowSettingsBundle } from '../../../lib/api';
import { FieldToggleList } from './FieldToggleList';
import { Checkbox, Hint, ModelSelect, OptionSelect, SaveBar } from './common';

type Update = (patch: Partial<WorkflowSettingsBundle>) => void;
interface FormProps {
  settings: WorkflowSettingsBundle;
  onSaved: Update;
}

/** Runs a save, keeps a busy flag and the error message. */
function useSave() {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setSaving(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };
  return { saving, error, run };
}

export function EntryDataForm({ settings, onSaved }: FormProps) {
  const [value, setValue] = useState(settings.entryData);
  const { saving, error, run } = useSave();
  return (
    <div className="gc-stack">
      <FieldToggleList intro="Ticked fields from the Dashboard are used in the job search." options={ENTRY_FIELD_OPTIONS} value={value} onChange={setValue} />
      <SaveBar saving={saving} error={error} onSave={() => run(async () => onSaved({ entryData: await api.settings.saveEntryData(value) }))} />
    </div>
  );
}

export function CandidateDataForm({ settings, onSaved }: FormProps) {
  const [value, setValue] = useState(settings.candidateData);
  const { saving, error, run } = useSave();
  return (
    <div className="gc-stack">
      <FieldToggleList intro="Ticked fields from the CV tab are used to generate your CV." options={CANDIDATE_FIELD_OPTIONS} value={value} onChange={setValue} selectAllLabel="Include all" />
      <SaveBar saving={saving} error={error} onSave={() => run(async () => onSaved({ candidateData: await api.settings.saveCandidateData(value) }))} />
    </div>
  );
}

export function FormFieldsForm({ settings, onSaved }: FormProps) {
  const [value, setValue] = useState(settings.formFields);
  const [prompt, setPrompt] = useState(settings.texts.applyFormPrompt);
  const { saving, error, run } = useSave();
  const save = () =>
    run(async () => {
      const formFields = await api.settings.saveFormFields(value);
      let texts = settings.texts;
      if (prompt !== settings.texts.applyFormPrompt) {
        const r = await api.settings.saveText('applyFormPrompt', { value: prompt });
        texts = { ...texts, applyFormPrompt: r.value ?? prompt };
      }
      onSaved({ formFields, texts });
    });
  return (
    <div className="gc-stack">
      <FieldToggleList intro="Ticked fields from Account → Personal Information are used to fill application forms." options={FORM_FIELD_OPTIONS} value={value} onChange={setValue} />
      <div className="gc-field">
        <TextArea label="AI prompt" rows={18} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        <Hint>
          Sent once per application form page. Filled in automatically: {'{JOB_URL}'} = job advert, {'{CANDIDATE_DATA}'} = CV tab fields ticked in
          'Get candidate's data', {'{PERSONAL_INFO}'} = fields ticked above, {'{CV_FILE}'} = CV file name, {'{PAGE}'} = page URL, title, headings,
          errors and text, {'{FIELDS}'} = form fields and buttons with ids, {'{HISTORY}'} = actions on earlier pages, {'{TODAY}'} = today's date. The
          AI must answer with the same JSON format.
        </Hint>
      </div>
      <SaveBar saving={saving} error={error} onSave={save} />
    </div>
  );
}

export function PdfCvForm({ settings, onSaved }: FormProps) {
  const [value, setValue] = useState(settings.pdfCv);
  const { saving, error, run } = useSave();
  return (
    <div className="gc-stack">
      <div className="gc-field">
        <Switch label="ID Generation" checked={value.idGeneration} onChange={(e) => setValue({ ...value, idGeneration: e.target.checked })} />
        <Hint>Adds a unique ID to each CV file name ("Fullname-ID.pdf") so the right CV is uploaded for each application.</Hint>
      </div>
      <OptionSelect label="Keep CVs for" value={value.retention} options={CV_RETENTION_OPTIONS} onChange={(retention) => setValue({ ...value, retention })} />
      <Hint>CVs are stored in your Gatecrasher storage (Account → Storage → CVs).</Hint>
      <SaveBar saving={saving} error={error} onSave={() => run(async () => onSaved({ pdfCv: await api.settings.savePdfCv(value) }))} />
    </div>
  );
}

const WAIT_OPTIONS = [
  { value: 60, label: '1 minute' },
  { value: 120, label: '2 minutes' },
  { value: 180, label: '3 minutes' },
  { value: 300, label: '5 minutes' },
  { value: 600, label: '10 minutes' },
];

export function CreateAccountForm({ settings, onSaved, mailbox }: FormProps & { mailbox: string }) {
  const [enabled, setEnabled] = useState(settings.createAccount.enabled);
  const [codeWaitSec, setCodeWaitSec] = useState(settings.createAccount.codeWaitSec);
  const [password, setPassword] = useState('');
  const { saving, error, run } = useSave();
  const has = settings.createAccount.hasPassword;
  const waitOptions = WAIT_OPTIONS.some((o) => o.value === codeWaitSec) ? WAIT_OPTIONS : [...WAIT_OPTIONS, { value: codeWaitSec, label: `${codeWaitSec} seconds` }];
  return (
    <div className="gc-stack">
      <p className="gc-muted" style={{ margin: 0 }}>
        When a website asks to sign up or log in before applying, the app creates an account with your email and the password below. If the account
        already exists, it resets the password. It reads the verification email, enters the code or opens the link, then carries on with the
        application. Captchas still ask you for help. Accounts are listed in Account → Storage → Accounts.
      </p>
      <Switch label="Create accounts automatically" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
      <div className="gc-field">
        <label>Email address</label>
        <div className="gc-readonly">{mailbox || <span className="gc-error-text">No mailbox linked</span>}</div>
        <Hint>From Settings → Email Connector. The app reads this mailbox for verification emails.</Hint>
      </div>
      <div className="gc-field">
        <TextField
          label="Account password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={has ? '•••••••• (saved — type to replace)' : 'Same password for every new account'}
        />
        <Hint>Stored encrypted and never sent to the AI. Use a strong one (upper and lower case, a number and a symbol) so most websites accept it.</Hint>
      </div>
      <OptionSelect label="Wait for the verification email" value={codeWaitSec} options={waitOptions} onChange={setCodeWaitSec} />
      <SaveBar
        saving={saving}
        error={error}
        onSave={() => run(async () => onSaved({ createAccount: await api.settings.saveCreateAccount({ enabled, password, codeWaitSec }) }))}
      />
    </div>
  );
}

function AiCallFields({ value, onChange, hint, ai }: { value: AiCallSettings; onChange: (v: AiCallSettings) => void; hint: string; ai: AiConnectorInfo | null }) {
  return (
    <>
      <div className="gc-field">
        <TextArea label="AI prompt" rows={10} value={value.prompt} onChange={(e) => onChange({ ...value, prompt: e.target.value })} />
        <Hint>{hint}</Hint>
      </div>
      <ModelSelect value={value.model} onChange={(model) => onChange({ ...value, model })} models={ai?.models ?? []} defaultModel={ai?.model ?? ''} />
      <Checkbox label="Enable web search" checked={value.webSearch} onChange={(webSearch) => onChange({ ...value, webSearch })} />
    </>
  );
}

function InnerStep({ index, title, children }: { index: number; title: string; children: React.ReactNode }) {
  return (
    <div className="gc-substep">
      <h3><span className="gc-step-num">{index}</span>{title}</h3>
      <div className="gc-stack" style={{ gap: 12 }}>{children}</div>
    </div>
  );
}

export function FilterForm({ settings, onSaved, ai }: FormProps & { ai: AiConnectorInfo | null }) {
  const [value, setValue] = useState(settings.filter);
  // Number fields are kept as typed text until saved.
  const [nums, setNums] = useState({ maxUrls: String(value.maxUrls), timeoutSec: String(value.timeoutSec), concurrency: String(value.concurrency) });
  const { saving, error, run } = useSave();
  const num = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN);
  const valid = Object.values(nums).every((v) => num(v) >= 1);
  const numField = (key: keyof typeof nums, label: string, title?: string) => (
    <TextField label={label} title={title} type="number" min={1} value={nums[key]} onChange={(e) => setNums({ ...nums, [key]: e.target.value })} />
  );
  return (
    <div className="gc-stack">
      <InnerStep index={1} title="Collect URLs">
        {numField('maxUrls', 'Collect URLs per company', "The most URLs collected from each company's website (careers page links + sitemap). More URLs = more pages checked, but a longer search.")}
      </InnerStep>
      <InnerStep index={2} title="AI check">
        <AiCallFields
          ai={ai}
          value={value.aiCheck}
          onChange={(aiCheck) => setValue({ ...value, aiCheck })}
          hint="Sent once per company with all collected URLs as {URLS}. Only the URLs the AI keeps are read. {COMPANY_NAME}, {COMPANY_DOMAIN} and the Dashboard {X} values are filled in too."
        />
      </InnerStep>
      <InnerStep index={3} title="Read each page">
        {numField('timeoutSec', 'Wait for each page (seconds)')}
        {numField('concurrency', 'Links read at the same time')}
      </InnerStep>
      <InnerStep index={4} title="Decide whether to keep each page">
        <AiCallFields
          ai={ai}
          value={value.aiKeep}
          onChange={(aiKeep) => setValue({ ...value, aiKeep })}
          hint="Sent per company, up to 20 pages per call, as {PAGES} (URL, page title, Google job data if any, page text). {COMPANY_NAME} and the Dashboard {X} values are filled in too."
        />
      </InnerStep>
      <SaveBar
        saving={saving}
        error={error}
        disabled={!valid}
        onSave={() =>
          run(async () =>
            onSaved({ filter: await api.settings.saveFilter({ ...value, maxUrls: num(nums.maxUrls), timeoutSec: num(nums.timeoutSec), concurrency: num(nums.concurrency) }) }),
          )
        }
      />
    </div>
  );
}

/** Editable text setting (query / prompt). `aiOptions` adds a model chooser and a web search tickbox. */
export function TextSettingForm({ settings, onSaved, setting, label, hint, rows = 4, code, aiOptions, ai }: FormProps & {
  setting: WorkflowTextSetting;
  label: string;
  hint?: string;
  rows?: number;
  code?: boolean;
  aiOptions?: boolean;
  ai: AiConnectorInfo | null;
}) {
  const savedText = settings.texts[setting];
  const savedOpts = settings.aiOptions[setting];
  const [value, setValue] = useState(savedText);
  const [opts, setOpts] = useState<AiModelSettings>(savedOpts);
  const { saving, error, run } = useSave();
  const optsChanged = !!aiOptions && (opts.model !== savedOpts.model || opts.webSearch !== savedOpts.webSearch);
  const webSearch = opts.webSearch ?? ai?.webSearch ?? false;

  const save = () =>
    run(async () => {
      const r = await api.settings.saveText(setting, { ...(value !== savedText ? { value } : {}), ...(optsChanged ? { aiOptions: opts } : {}) });
      onSaved({
        texts: { ...settings.texts, [setting]: r.value ?? savedText },
        aiOptions: { ...settings.aiOptions, [setting]: r.aiOptions ?? savedOpts },
      });
    });

  return (
    <div className="gc-stack" style={{ gap: 12 }}>
      <div className="gc-field">
        <label>{label}</label>
        {hint && <Hint>{hint}</Hint>}
        <textarea className={`gc-textarea ${code ? 'gc-textarea--code' : ''}`} rows={rows} spellCheck={!code} value={value} onChange={(e) => setValue(e.target.value)} />
      </div>
      {aiOptions && (
        <>
          <ModelSelect value={opts.model} onChange={(model) => setOpts({ ...opts, model })} models={ai?.models ?? []} defaultModel={ai?.model ?? ''} />
          <Checkbox label="Enable web search" checked={webSearch} onChange={(w) => setOpts({ ...opts, webSearch: w })} />
        </>
      )}
      <SaveBar saving={saving} error={error} disabled={value === savedText && !optsChanged} onSave={save} />
    </div>
  );
}
