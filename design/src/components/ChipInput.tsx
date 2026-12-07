// Text input + "Add" (button, Enter or leaving the field) that adds the typed value as a removable chip.
// Used for job titles and company names. Ported from Job Spammer src/ui/components/ChipInput.tsx.
import { useId, useState } from 'react';
import { Button } from './Button';
import { Chip } from './Display';

export interface ChipInputProps {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  required?: boolean;
}

export function ChipInput({ label, values, onChange, placeholder, required }: ChipInputProps) {
  const id = useId();
  const [draft, setDraft] = useState('');

  const add = () => {
    const name = draft.trim();
    if (name && !values.some((v) => v.toLowerCase() === name.toLowerCase())) onChange([...values, name]);
    setDraft('');
  };

  return (
    <div className="gc-field">
      <label htmlFor={id}>{label} {required ? <span className="gc-required">*</span> : <span className="gc-optional">(optional)</span>}</label>
      <div className="gc-row" style={{ flexWrap: 'nowrap' }}>
        <input
          id={id}
          className="gc-input"
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          onBlur={add}
        />
        <Button onClick={add} disabled={!draft.trim()}>Add</Button>
      </div>
      {values.length > 0 && (
        <div className="gc-row" style={{ gap: 8 }}>
          {values.map((v) => <Chip key={v} onRemove={() => onChange(values.filter((x) => x !== v))}>{v}</Chip>)}
        </div>
      )}
    </div>
  );
}
