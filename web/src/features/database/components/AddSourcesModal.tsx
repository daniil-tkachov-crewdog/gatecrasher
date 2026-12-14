// "Add" pop-up of the Database tab. First screen: "Upload a file" or "Enter manually".
// Manual: one row per website (type, name, main domain, career page); "Add more" adds rows.
// Ported from Job Spammer ui/features/database/AddSourcesModal.tsx.
import { useState } from 'react';
import { Button, Modal } from '@gatecrasher/design';
import { JOB_SOURCE_OPTIONS, type DbEntryInput, type JobSource } from '@gatecrasher/scripts/contracts';
import { FileImport } from './FileImport';
import { validUrl, withScheme } from './urls';
import { useLabels } from '../../../lib/ui';

const emptyRow = (type: JobSource): DbEntryInput => ({ type, name: '', domain: '', careersUrl: '' });

export function TypeSelect({ value, onChange, label }: { value: JobSource; onChange: (t: JobSource) => void; label?: string }) {
  const typeLabel = useLabels('database').colType;
  return (
    <select className="gc-select" aria-label={label ?? typeLabel} value={value} onChange={(e) => onChange(e.target.value as JobSource)}>
      {JOB_SOURCE_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

interface Props {
  defaultType: JobSource;
  onClose: () => void;
  onAdd: (entries: DbEntryInput[]) => void;
}

export function AddSourcesModal({ defaultType, onClose, onAdd }: Props) {
  const [mode, setMode] = useState<'choose' | 'manual' | 'file'>('choose');
  const [rows, setRows] = useState<DbEntryInput[]>([emptyRow(defaultType)]);
  const [tried, setTried] = useState(false);
  const L = useLabels('database');

  const set = (i: number, patch: Partial<DbEntryInput>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  const errors = rows.map((r) => ({ name: !r.name.trim(), domain: !validUrl(r.domain), careersUrl: !validUrl(r.careersUrl) }));
  const hasErrors = errors.some((e) => e.name || e.domain || e.careersUrl);
  const bad = (b: boolean | undefined) => (tried && b ? 'gc-input gc-input--error' : 'gc-input');

  const submit = () => {
    setTried(true);
    if (hasErrors) return;
    onAdd(rows.map((r) => ({ type: r.type, name: r.name.trim(), domain: new URL(withScheme(r.domain)).hostname.replace(/^www\./, ''), careersUrl: withScheme(r.careersUrl) })));
  };

  const back = <Button onClick={() => setMode('choose')}>{L.back}</Button>;

  if (mode === 'choose')
    return (
      <Modal title={L.addTitle} onClose={onClose}>
        <div className="gc-grid-2">
          {[
            { id: 'file' as const, icon: '⇪', title: L.uploadTitle, hint: L.uploadHint },
            { id: 'manual' as const, icon: '⌨', title: L.manualTitle, hint: L.manualHint },
          ].map((c) => (
            <button key={c.id} type="button" className="gc-choice" onClick={() => setMode(c.id)}>
              <span className="gc-choice__icon">{c.icon}</span>
              <strong>{c.title}</strong>
              <span className="gc-hint">{c.hint}</span>
            </button>
          ))}
        </div>
      </Modal>
    );

  if (mode === 'file')
    return (
      <Modal title={L.uploadTitle} onClose={onClose} wide>
        <FileImport defaultType={defaultType} onAdd={onAdd} back={back} />
      </Modal>
    );

  return (
    <Modal
      title={L.addTitle}
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={() => setRows((rs) => [...rs, emptyRow(rs[rs.length - 1]?.type ?? defaultType)])}>{L.addMore}</Button>
          <span style={{ flex: 1 }} />
          {back}
          <Button variant="primary" onClick={submit}>{L.addScrape}</Button>
        </>
      }
    >
      <div className="gc-source-rows">
        <div className="gc-source-row gc-source-row--head">
          <span>{L.colType}</span><span>{L.colName}</span><span>{L.colDomain}</span><span>{L.colCareer}</span><span />
        </div>
        {rows.map((r, i) => (
          <div key={i} className="gc-source-row">
            <TypeSelect value={r.type} onChange={(type) => set(i, { type })} />
            <input aria-label={L.colName} className={bad(errors[i]?.name)} value={r.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="Acme Ltd" />
            <input aria-label={L.colDomain} className={bad(errors[i]?.domain)} value={r.domain} onChange={(e) => set(i, { domain: e.target.value })} placeholder="acme.com" />
            <input aria-label={L.colCareer} className={bad(errors[i]?.careersUrl)} value={r.careersUrl} onChange={(e) => set(i, { careersUrl: e.target.value })} placeholder="acme.com/careers" />
            <button type="button" className="gc-icon-btn" title={L.removeRow} disabled={rows.length === 1} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        {tried && hasErrors && <p className="gc-error-text">{L.rowsError}</p>}
      </div>
    </Modal>
  );
}
