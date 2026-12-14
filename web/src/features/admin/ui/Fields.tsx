// Admin → UI: a form built from a field list (text, long text, switches, links, lists, repeatable items).
import { useId } from 'react';
import { Switch } from '@gatecrasher/design';

type Obj = Record<string, unknown>;

export type Field =
  | { k: string; l: string; t: 'text' | 'textarea' | 'markdown' | 'bool' | 'number' | 'link' | 'strings' | 'numbers'; hint?: string }
  | { k: string; l: string; t: 'select'; options: string[]; hint?: string }
  | { k: string; l: string; t: 'items'; fields: Field[]; item: string; make: () => Obj; hint?: string };

const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));

function Text({ label, value, onChange, hint, rows, mono }: { label: string; value: string; onChange: (v: string) => void; hint?: string | undefined; rows?: number; mono?: boolean }) {
  const id = useId();
  return (
    <div className="gc-field">
      <label htmlFor={id}>{label}</label>
      {rows ? (
        <textarea id={id} className="gc-textarea" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} style={mono ? { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 13 } : undefined} />
      ) : (
        <input id={id} className="gc-input" value={value} onChange={(e) => onChange(e.target.value)} />
      )}
      {hint && <span className="gc-hint">{hint}</span>}
    </div>
  );
}

/** Up / down / remove buttons of a list entry. */
export function MoveButtons({ i, n, onMove, onRemove }: { i: number; n: number; onMove: (to: number) => void; onRemove: () => void }) {
  return (
    <span className="gc-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
      <button type="button" className="admin-mini" title="Move up" disabled={i === 0} onClick={() => onMove(i - 1)}>↑</button>
      <button type="button" className="admin-mini" title="Move down" disabled={i === n - 1} onClick={() => onMove(i + 1)}>↓</button>
      <button type="button" className="admin-mini admin-mini--danger" title="Remove" onClick={onRemove}>✕</button>
    </span>
  );
}

export function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x as T);
  return next;
}

function Items({ field, value, onChange }: { field: Extract<Field, { t: 'items' }>; value: Obj[]; onChange: (v: Obj[]) => void }) {
  const first = field.fields[0];
  return (
    <div className="gc-field">
      <label>{field.l}</label>
      {field.hint && <span className="gc-hint">{field.hint}</span>}
      <div className="admin-items">
        {value.map((item, i) => (
          <div key={i} className="admin-item">
            <div className="admin-item__head">
              <span className="gc-truncate">{field.item} {i + 1}{first && str(item[first.k]) ? ` · ${str(item[first.k])}` : ''}</span>
              <MoveButtons i={i} n={value.length} onMove={(to) => onChange(move(value, i, to))} onRemove={() => onChange(value.filter((_, j) => j !== i))} />
            </div>
            <Fields fields={field.fields} value={item} onChange={(v) => onChange(value.map((x, j) => (j === i ? v : x)))} />
          </div>
        ))}
        <div><button type="button" className="admin-mini" onClick={() => onChange([...value, field.make()])}>+ Add {field.item.toLowerCase()}</button></div>
      </div>
    </div>
  );
}

function One({ field, value, onChange }: { field: Field; value: unknown; onChange: (v: unknown) => void }) {
  switch (field.t) {
    case 'text':
      return <Text label={field.l} hint={field.hint} value={str(value)} onChange={onChange} />;
    case 'textarea':
      return <Text label={field.l} hint={field.hint} value={str(value)} onChange={onChange} rows={3} />;
    case 'markdown':
      return <Text label={field.l} hint={field.hint ?? 'Markdown: "## " heading, "- " list item, **bold**, [link text](/page). Blank line = new paragraph.'} value={str(value)} onChange={onChange} rows={16} mono />;
    case 'number':
      return (
        <div className="gc-field">
          <label>{field.l}</label>
          <input className="gc-input" type="number" step="any" value={typeof value === 'number' ? value : ''} onChange={(e) => onChange(e.target.valueAsNumber)} />
          {field.hint && <span className="gc-hint">{field.hint}</span>}
        </div>
      );
    case 'bool':
      return <Switch label={field.l} {...(field.hint ? { hint: field.hint } : {})} checked={value === true} onChange={(e) => onChange(e.target.checked)} />;
    case 'select':
      return (
        <div className="gc-field">
          <label>{field.l}</label>
          <select className="gc-select" value={str(value)} onChange={(e) => onChange(e.target.value)}>
            {field.options.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </div>
      );
    case 'link': {
      const link = (value ?? {}) as Obj;
      return (
        <div className="gc-field">
          <label>{field.l}</label>
          <div className="gc-grid-2">
            <input className="gc-input" placeholder="Text (empty = hidden)" value={str(link.label)} onChange={(e) => onChange({ ...link, label: e.target.value })} />
            <input className="gc-input" placeholder="Link, e.g. /pricing or /#faq" value={str(link.href)} onChange={(e) => onChange({ ...link, href: e.target.value })} />
          </div>
          {field.hint && <span className="gc-hint">{field.hint}</span>}
        </div>
      );
    }
    case 'strings':
    case 'numbers': {
      const list = Array.isArray(value) ? value.map(str) : [];
      return (
        <Text
          label={field.l}
          hint={field.hint ?? 'One per line.'}
          rows={Math.min(8, Math.max(3, list.length + 1))}
          value={list.join('\n')}
          onChange={(v) => {
            const lines = v.split('\n');
            onChange(field.t === 'numbers' ? lines.map((l) => Number(l.trim())).filter((n) => Number.isFinite(n) && n > 0) : lines);
          }}
        />
      );
    }
    case 'items':
      return <Items field={field} value={Array.isArray(value) ? (value as Obj[]) : []} onChange={onChange} />;
  }
}

/** Trims the empty lines left by list fields (kept while typing so new lines can be added). */
export function tidy(v: unknown): unknown {
  if (Array.isArray(v)) return v.every((x) => typeof x === 'string') ? (v as string[]).filter((s) => s.trim()) : v.map(tidy);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tidy(x)]));
  return v;
}

export function Fields({ fields, value, onChange }: { fields: Field[]; value: Obj; onChange: (v: Obj) => void }) {
  return (
    <div className="gc-stack" style={{ gap: 14 }}>
      {fields.map((f) => <One key={f.k} field={f} value={value[f.k]} onChange={(v) => onChange({ ...value, [f.k]: v })} />)}
    </div>
  );
}
