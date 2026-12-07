// Field that holds the added values as chips, with a text box inside it: Enter, comma or leaving the box adds the typed
// value; Backspace on an empty box removes the last chip. Used for job titles, company names and skills.
// Ported from Job Spammer src/ui/components/ChipInput.tsx.
import { useId, useRef, useState } from 'react';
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
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState('');

  const add = () => {
    const name = draft.trim();
    if (name && !values.some((v) => v.toLowerCase() === name.toLowerCase())) onChange([...values, name]);
    setDraft('');
  };

  return (
    <div className="gc-field">
      <label htmlFor={id}>{label} {required ? <span className="gc-required">*</span> : <span className="gc-optional">(optional)</span>}</label>
      <div className="gc-input gc-chipbox" onClick={() => input.current?.focus()}>
        {values.map((v) => <Chip key={v} on onRemove={() => onChange(values.filter((x) => x !== v))}>{v}</Chip>)}
        <input
          ref={input}
          id={id}
          className="gc-chipbox__input"
          value={draft}
          placeholder={values.length ? 'Add another…' : placeholder}
          enterKeyHint="done"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
            else if (e.key === 'Backspace' && !draft && values.length) onChange(values.slice(0, -1));
          }}
          onBlur={add}
        />
      </div>
    </div>
  );
}
