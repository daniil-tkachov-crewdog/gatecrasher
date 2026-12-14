// Small building blocks shared by the settings screens.
import { useId, type ReactNode } from 'react';
import { Button, ChoiceChips } from '@gatecrasher/design';
import { PROVIDER_DEFAULT_MODEL, providerOf, type AiProvider, type EmailConnectionStatus } from '@gatecrasher/scripts/contracts';

/** Connection state shown by a status dot (mailbox, AI key). */
export type ConnectionStatus = EmailConnectionStatus;

export function Hint({ children }: { children: ReactNode }) {
  return <span className="gc-hint">{children}</span>;
}

export function SaveBar({ saving, disabled, onSave, label = 'Save', savingLabel = 'Saving…', error }: { saving: boolean; disabled?: boolean; onSave: () => void; label?: string; savingLabel?: string; error?: string | null }) {
  return (
    <div className="gc-row" style={{ justifyContent: 'flex-end' }}>
      {error && <span className="gc-error-text">{error}</span>}
      <Button variant="primary" onClick={onSave} disabled={saving || disabled}>{saving ? savingLabel : label}</Button>
    </div>
  );
}

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="gc-check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** Labelled native select with value/label options. */
export function OptionSelect<T extends string | number>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string; disabled?: boolean }[];
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="gc-field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        className="gc-select"
        value={String(value)}
        onChange={(e) => {
          const o = options.find((x) => String(x.value) === e.target.value);
          if (o) onChange(o.value);
        }}
      >
        {options.map((o) => <option key={String(o.value)} value={String(o.value)} disabled={o.disabled}>{o.label}</option>)}
      </select>
    </div>
  );
}

const PROVIDERS = [
  { value: 'openai', label: 'ChatGPT' },
  { value: 'gemini', label: 'Gemini' },
] as const;

/**
 * Model chooser with a ChatGPT / Gemini switch: '' = the admin default model (Admin → Settings). Switching picks the
 * admin default when it is that company's model, else that company's default model. noDefault hides the '' choice.
 */
export function ModelSelect({ value, onChange, models, defaultModel, noDefault, label = 'Choose the model' }: {
  value: string;
  onChange: (v: string) => void;
  models: string[];
  defaultModel: string;
  noDefault?: boolean;
  label?: string;
}) {
  const provider = providerOf(value || defaultModel || PROVIDER_DEFAULT_MODEL.openai);
  const defaultHere = !noDefault && !!defaultModel && providerOf(defaultModel) === provider;
  const own = models.filter((m) => providerOf(m) === provider);
  const list = value && !own.includes(value) ? [value, ...own] : own;
  const switchTo = (p: AiProvider) => {
    if (p === provider) return;
    onChange(!noDefault && defaultModel && providerOf(defaultModel) === p ? '' : PROVIDER_DEFAULT_MODEL[p]);
  };
  return (
    <div className="gc-stack" style={{ gap: 6 }}>
      <ChoiceChips label="AI" options={PROVIDERS} value={provider} onChange={switchTo} />
      <OptionSelect
        label={label}
        value={value}
        onChange={onChange}
        options={[
          ...(defaultHere ? [{ value: '', label: `Default model (${defaultModel})` }] : []),
          ...list.map((m) => ({ value: m, label: m })),
        ]}
      />
    </div>
  );
}

const STATUS: Record<ConnectionStatus, { label: string; tone: string }> = {
  missing: { label: 'Not connected', tone: 'danger' },
  invalid: { label: 'Rejected', tone: 'danger' },
  checking: { label: 'Checking…', tone: 'warning' },
  unverified: { label: 'Not verified', tone: 'warning' },
  connected: { label: 'Connected', tone: 'success' },
};

export function StatusDot({ status, label, title }: { status: ConnectionStatus; label?: string; title?: string | undefined }) {
  const s = STATUS[status];
  return (
    <span className="gc-status" title={title}>
      <span className={`gc-status__dot gc-status__dot--${s.tone}`} />
      {label ?? s.label}
    </span>
  );
}
