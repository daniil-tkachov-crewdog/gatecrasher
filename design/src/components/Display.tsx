import type { ReactNode } from 'react';

export function Chip({ children, tone, on, onRemove }: { children: ReactNode; tone?: 'success' | 'warning' | 'danger'; on?: boolean; onRemove?: () => void }) {
  return (
    <span className={`gc-chip ${tone ? `gc-badge--${tone}` : ''} ${on ? 'gc-chip--on' : ''}`}>
      {children}
      {onRemove && <button type="button" className="gc-chip__remove" onClick={(e) => { e.stopPropagation(); onRemove(); }} aria-label={`Remove ${typeof children === 'string' ? children : ''}`.trim()}>×</button>}
    </span>
  );
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="gc-stat">
      <div className="gc-stat__label">{label}</div>
      <div className="gc-stat__value">{value}</div>
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="gc-empty">{children}</div>;
}

export function Table({ columns, rows }: { columns: string[]; rows: ReactNode[][] }) {
  return (
    <table className="gc-table">
      <thead><tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => <tr key={i}>{r.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}
      </tbody>
    </table>
  );
}

export function Tabs({ tabs, active, onChange }: { tabs: string[]; active: string; onChange: (t: string) => void }) {
  return (
    <div className="gc-tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t} role="tab" aria-selected={t === active} className={`gc-tab ${t === active ? 'gc-tab--active' : ''}`} onClick={() => onChange(t)}>
          {t}
        </button>
      ))}
    </div>
  );
}
