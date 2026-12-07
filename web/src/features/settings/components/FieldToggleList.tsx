// Tick list of fields used by a workflow step ("Get the entry data", "Get candidate's data", "Fill up the forms").
import { Button } from '@gatecrasher/design';

export function FieldToggleList<K extends string>({ intro, options, value, onChange, selectAllLabel = 'Select all' }: {
  intro: string;
  options: { value: K; label: string }[];
  value: Record<K, boolean>;
  onChange: (v: Record<K, boolean>) => void;
  selectAllLabel?: string;
}) {
  const allOn = options.every((o) => value[o.value]);
  return (
    <div className="gc-stack" style={{ gap: 12 }}>
      <p className="gc-muted" style={{ margin: 0 }}>{intro}</p>
      <div>
        <Button onClick={() => onChange(Object.fromEntries(options.map((o) => [o.value, true])) as Record<K, boolean>)} disabled={allOn}>
          {selectAllLabel}
        </Button>
      </div>
      <ul className="gc-toggle-list">
        {options.map((o) => (
          <li key={o.value}>
            <label className="gc-check">
              <input type="checkbox" checked={value[o.value]} onChange={() => onChange({ ...value, [o.value]: !value[o.value] })} />
              {o.label}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
