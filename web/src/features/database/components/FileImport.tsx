// "Upload a file" screen of the Database "Add" pop-up. Reads an Excel / CSV / ODS spreadsheet in the browser (the file
// is never uploaded): every sheet, 3 columns — company name, company website, career page. A header row is skipped.
// "Run" adds the valid rows to the Database (then they are scraped). Ported from Job Spammer FileImport.tsx.
import { useRef, useState, type ReactNode } from 'react';
import { Button } from '@gatecrasher/design';
import type { DbEntryInput, JobSource } from '@gatecrasher/scripts/contracts';
import { TypeSelect } from './AddSourcesModal';
import { validUrl, withScheme } from './urls';

const ACCEPT = '.xlsx,.xls,.xlsm,.csv,.ods';

interface Parsed {
  fileName: string;
  rows: Omit<DbEntryInput, 'type'>[];
  skipped: string[];
}

const cell = (v: unknown): string => String(v ?? '').trim();

async function parseFile(file: File): Promise<Parsed> {
  const { read, utils } = await import('xlsx');
  const wb = read(await file.arrayBuffer());
  const rows: Parsed['rows'] = [];
  const skipped: string[] = [];
  const seen = new Set<string>();
  for (const name of wb.SheetNames) {
    const sheet = wb.Sheets[name];
    if (!sheet) continue;
    const data = utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false, defval: '' });
    data.forEach((r, i) => {
      const [company, site, careers] = [cell(r[0]), cell(r[1]), cell(r[2])];
      if (!company && !site && !careers) return;
      const where = `${wb.SheetNames.length > 1 ? `${name} ` : ''}row ${i + 1}`;
      if (!validUrl(site) || !validUrl(careers) || !company) {
        // First row without links = column headers.
        if (i > 0 || validUrl(site) || validUrl(careers)) skipped.push(`${where}: ${[company, site, careers].join(' | ') || 'empty'}`);
        return;
      }
      const careersUrl = withScheme(careers);
      if (seen.has(careersUrl.toLowerCase())) {
        skipped.push(`${where}: duplicate career page`);
        return;
      }
      seen.add(careersUrl.toLowerCase());
      rows.push({ name: company, domain: new URL(withScheme(site)).hostname.replace(/^www\./, ''), careersUrl });
    });
  }
  return { fileName: file.name, rows, skipped };
}

interface Props {
  defaultType: JobSource;
  onAdd: (entries: DbEntryInput[]) => void;
  back: ReactNode;
}

export function FileImport({ defaultType, onAdd, back }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [type, setType] = useState<JobSource>(defaultType);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const clear = () => {
    setParsed(null);
    if (input.current) input.current.value = '';
  };

  const load = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    setError('');
    setParsed(null);
    try {
      const p = await parseFile(file);
      if (!p.rows.length) setError('No valid rows found. Each row needs: company name, website, career page.');
      setParsed(p);
    } catch (err) {
      setError(`Could not read the file: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setReading(false);
      if (input.current) input.current.value = '';
    }
  };

  const run = () => {
    if (!parsed?.rows.length) return;
    const entries = parsed.rows.map((r) => ({ ...r, type }));
    clear();
    onAdd(entries);
  };

  return (
    <div className="gc-stack">
      <div className="gc-field">
        <label>Type of all websites in the file</label>
        <TypeSelect value={type} onChange={setType} label="Type of all websites in the file" />
      </div>

      <button
        type="button"
        className={`gc-dropzone ${dragOver ? 'gc-dropzone--over' : ''}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); void load(e.dataTransfer.files[0]); }}
      >
        <span className="gc-choice__icon">⇪</span>
        <strong>{reading ? 'Reading…' : 'Click or drop a spreadsheet here'}</strong>
        <span className="gc-hint">Excel (.xlsx, .xls), CSV or ODS · 3 columns: company name, website, career page</span>
      </button>
      <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => void load(e.target.files?.[0])} />

      {parsed && (
        <div className="gc-callout">
          <div className="gc-row" style={{ justifyContent: 'space-between' }}>
            <strong className="gc-truncate">{parsed.fileName}</strong>
            <button type="button" className="gc-icon-btn" title="Remove file" onClick={clear}>×</button>
          </div>
          <p className="gc-hint">{parsed.rows.length} websites ready{parsed.skipped.length ? ` · ${parsed.skipped.length} rows skipped` : ''}</p>
          {parsed.rows.length > 0 && (
            <ul className="gc-scroll-list">
              {parsed.rows.map((r) => <li key={r.careersUrl} className="gc-truncate">{r.name} — {r.domain} — {r.careersUrl}</li>)}
            </ul>
          )}
          {parsed.skipped.length > 0 && (
            <details className="gc-text--danger">
              <summary>Skipped rows</summary>
              <ul className="gc-scroll-list">{parsed.skipped.map((s) => <li key={s} className="gc-truncate">{s}</li>)}</ul>
            </details>
          )}
        </div>
      )}
      {error && <p className="gc-error-text">{error}</p>}

      <div className="gc-row" style={{ justifyContent: 'space-between' }}>
        {back}
        <Button variant="primary" disabled={!parsed?.rows.length} onClick={run}>Run</Button>
      </div>
    </div>
  );
}
