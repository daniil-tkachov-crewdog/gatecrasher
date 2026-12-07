// Row of pill buttons for picking one option (value: T) or several (value: T[]).
import { useId } from 'react';

interface Option<T extends string> { value: T; label: string; disabled?: boolean }

interface BaseProps<T extends string> {
  label?: string;
  options: readonly Option<T>[];
  scroll?: boolean;
}

type Props<T extends string> = BaseProps<T> & (
  | { multiple: true; value: T[]; onChange: (value: T[]) => void }
  | { multiple?: false; value: T; onChange: (value: T) => void }
);

export function ChoiceChips<T extends string>(props: Props<T>) {
  const id = useId();
  const { label, options, scroll } = props;
  const isOn = (v: T) => (props.multiple ? props.value.includes(v) : props.value === v);
  const pick = (v: T) => {
    if (props.multiple) props.onChange(props.value.includes(v) ? props.value.filter((x) => x !== v) : [...props.value, v]);
    else props.onChange(v);
  };
  return (
    <div className="gc-field">
      {label && <span className="gc-label" id={id}>{label}</span>}
      <div className={`gc-choices ${scroll ? 'gc-choices--scroll' : ''}`} role="group" aria-labelledby={label ? id : undefined}>
        {options.map((o) => (
          <button key={o.value} type="button" className="gc-choice-chip" aria-pressed={isOn(o.value)} disabled={o.disabled} onClick={() => pick(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
