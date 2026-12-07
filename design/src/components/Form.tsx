import { useId, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

type Labeled = { label: string };

export function TextField({ label, ...rest }: Labeled & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="gc-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="gc-input" {...rest} />
    </div>
  );
}

export function TextArea({ label, ...rest }: Labeled & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <div className="gc-field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} className="gc-textarea" {...rest} />
    </div>
  );
}

export function Select({ label, options, ...rest }: Labeled & { options: string[] } & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <div className="gc-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="gc-select" {...rest}>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </div>
  );
}

export function Switch({ label, hint, ...rest }: Labeled & { hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="gc-switch">
      <span className="gc-switch__text">{label}{hint && <span className="gc-switch__hint">{hint}</span>}</span>
      <input type="checkbox" role="switch" {...rest} />
    </label>
  );
}
