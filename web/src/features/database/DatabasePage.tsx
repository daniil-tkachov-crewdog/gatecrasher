// Database tab: hand-picked company / agency websites and the links scraped from their career pages.
// Toolbar: type filter, Sync (re-scrape all non-frozen), Delete / Freeze (ticked rows), Add (pop-up, then scrape).
// While anything is being scraped the state is polled. Ported from Job Spammer ui/features/database/DatabaseScreen.tsx.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Icon, Modal, PageHeader } from '@gatecrasher/design';
import { JOB_SOURCE_OPTIONS, type DbEntry, type DbEntryInput, type DbState, type JobSource } from '@gatecrasher/scripts/contracts';
import { api } from '../../lib/api';
import { AddSourcesModal } from './components/AddSourcesModal';
import { fill, useLabels } from '../../lib/ui';

type Filter = JobSource | 'all';
const POLL_MS = 3000;

const fmtDate = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });

function LinkCell({ url }: { url: string }) {
  return (
    <a className="gc-link gc-truncate" href={url} target="_blank" rel="noreferrer noopener" title={url}>
      {url.replace(/^https?:\/\//, '')}
    </a>
  );
}

export function DatabasePage() {
  const [state, setState] = useState<DbState>({ entries: [], syncing: [], active: [] });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [jobsOf, setJobsOf] = useState<DbEntry | null>(null);
  const L = useLabels('database');

  const apply = useCallback(async (p: Promise<DbState>) => {
    try {
      setState(await p);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => { void apply(api.database.state()); }, [apply]);

  const busy = state.syncing.length > 0;
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => void apply(api.database.state()), POLL_MS);
    return () => clearInterval(t);
  }, [busy, apply]);

  // Drop ticks of entries that no longer exist.
  useEffect(() => {
    const ids = new Set(state.entries.map((e) => e.id));
    setSelected((s) => ([...s].every((id) => ids.has(id)) ? s : new Set([...s].filter((id) => ids.has(id)))));
  }, [state.entries]);

  const rows = useMemo(() => state.entries.filter((e) => filter === 'all' || e.type === filter), [state.entries, filter]);
  const syncing = new Set(state.syncing);
  const active = new Set(state.active);
  const chosen = state.entries.filter((e) => selected.has(e.id));
  const allFrozen = chosen.length > 0 && chosen.every((e) => e.frozen);
  const allTicked = rows.length > 0 && rows.every((r) => selected.has(r.id));

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const remove = async () => {
    if (!confirm(fill(chosen.length === 1 ? L.confirmDeleteOne : L.confirmDeleteMany, { n: chosen.length }))) return;
    await apply(api.database.remove(chosen.map((e) => e.id)));
    setSelected(new Set());
  };

  const add = (entries: DbEntryInput[]) => {
    setAdding(false);
    void apply(api.database.add(entries));
  };

  return (
    <>
      <PageHeader title={L.title} description={L.description} actions={<span className="gc-text--muted">{fill(L.entries, { n: rows.length })}</span>} />

      <div className="gc-row gc-toolbar">
        <select className="gc-select" aria-label={L.typeFilter} value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          <option value="all">{L.allTypes}</option>
          {JOB_SOURCE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <span style={{ flex: 1 }} />
        <Button disabled={!state.entries.length || busy} onClick={() => void apply(api.database.sync())}>
          <Icon name="sync" />{busy ? fill(L.syncing, { n: state.syncing.length }) : L.sync}
        </Button>
        <Button disabled={!chosen.length} onClick={() => void apply(api.database.setFrozen(chosen.map((e) => e.id), !allFrozen))}>
          {allFrozen ? L.unfreeze : L.freeze}
        </Button>
        <Button variant="danger" disabled={!chosen.length} onClick={() => void remove()}>{L.delete}</Button>
        <Button variant="primary" onClick={() => setAdding(true)}><Icon name="plus" />{L.add}</Button>
      </div>

      {error && <div className="gc-alert gc-alert--danger" style={{ marginBottom: 16 }}>{error}</div>}

      <div className="gc-table-wrap gc-table-scroll">
        <table className="gc-table gc-table--fixed" style={{ minWidth: 720 }}>
          <thead>
            <tr>
              <th style={{ width: 56 }}>
                <input type="checkbox" aria-label={L.selectAll} checked={allTicked} disabled={!rows.length} onChange={() => setSelected(allTicked ? new Set() : new Set(rows.map((r) => r.id)))} />
              </th>
              <th>{L.colName}</th>
              <th>{L.colWebsite}</th>
              <th>{L.colCareer}</th>
              <th style={{ width: 130 }}>{L.colJobs}</th>
              <th style={{ width: 130 }}>{L.colAdded}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id} className={`${e.frozen ? 'gc-row--frozen' : ''} ${selected.has(e.id) ? 'gc-row--selected' : ''}`}>
                <td><input type="checkbox" aria-label={`Select ${e.name}`} checked={selected.has(e.id)} onChange={() => toggle(e.id)} /></td>
                <td title={e.name} style={{ fontWeight: 500 }}>{e.name}{e.frozen && <span className="gc-muted" style={{ fontWeight: 400 }}> · {L.frozen}</span>}</td>
                <td><LinkCell url={`https://${e.domain}`} /></td>
                <td><LinkCell url={e.careersUrl} /></td>
                <td>
                  {active.has(e.id) ? (
                    <span className="gc-text--muted">{L.scraping}</span>
                  ) : syncing.has(e.id) ? (
                    <span className="gc-text--muted">{L.queued}</span>
                  ) : e.lastError && !e.jobs.length ? (
                    <span className="gc-text--danger" title={e.lastError}>{L.failed}</span>
                  ) : (
                    <button type="button" className="gc-link-btn" disabled={!e.jobs.length} onClick={() => setJobsOf(e)}>
                      {fill(e.jobs.length === 1 ? L.linkOne : L.linkMany, { n: e.jobs.length })}
                    </button>
                  )}
                </td>
                <td className="gc-text--muted">{fmtDate(e.addedAt)}</td>
              </tr>
            ))}
            {loaded && !rows.length && (
              <tr><td colSpan={6} className="gc-empty">{L.empty}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {adding && <AddSourcesModal defaultType={filter === 'all' ? 'companies' : filter} onClose={() => setAdding(false)} onAdd={add} />}

      {jobsOf && (
        <Modal title={fill(L.jobsTitle, { name: jobsOf.name, n: jobsOf.jobs.length })} onClose={() => setJobsOf(null)} wide>
          <ol className="gc-link-list">
            {jobsOf.jobs.map((url) => <li key={url}><LinkCell url={url} /></li>)}
          </ol>
        </Modal>
      )}
    </>
  );
}
