// Dropdown with a checkbox list for picking several options. Closes on outside click or Escape.
// Ported from Job Spammer src/ui/components/MultiSelect.tsx.
import { useEffect, useRef, useState } from 'react';

export interface MultiSelectOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface MultiSelectProps<T extends string> {
  label: string;
  options: MultiSelectOption<T>[];
  value: T[];
  onChange: (value: T[]) => void;
  placeholder?: string;
  optional?: boolean;
}

export function MultiSelect<T extends string>({ label, options, value, onChange, placeholder = 'Any', optional = true }: MultiSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const toggle = (v: T) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  const summary = options.filter((o) => value.includes(o.value)).map((o) => o.label).join(', ');

  return (
    <div className="gc-field" ref={ref}>
      <label>{label} {optional && <span className="gc-optional">(optional)</span>}</label>
      <div className="gc-multiselect">
        <button type="button" className="gc-select gc-multiselect__trigger" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <span className={summary ? '' : 'gc-muted'}>{summary || placeholder}</span>
          <span aria-hidden>{open ? '▴' : '▾'}</span>
        </button>
        {open && (
          <ul className="gc-multiselect__menu" role="listbox" aria-multiselectable>
            {options.map((o) => (
              <li key={o.value}>
                <label className={`gc-multiselect__option ${o.disabled ? 'is-disabled' : ''}`}>
                  <input type="checkbox" checked={value.includes(o.value)} disabled={o.disabled} onChange={() => toggle(o.value)} />
                  {o.label}
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
