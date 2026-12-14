// Short live log of the running workflow: one line per step (entry data, search, CV generation, application, ...).
// Shown on the Dashboard in place of the report while a run is active. Reads the regular logs, keeps only step lines.
import { useEffect, useState } from 'react';
import type { LogEntry } from '@gatecrasher/scripts/contracts';
import { api } from '../../../lib/api';
import { useLabels } from '../../../lib/ui';

const POLL_MS = 2000;
const isStep = (e: LogEntry) =>
  /^(Workflow:|Step|Job \d+\/\d+:|CV generation)/.test(e.message) || e.type === 'apply' || e.type === 'error';

function icon(e: LogEntry): string {
  if (e.type === 'error' || e.outcome === 'failed') return '✕';
  if (e.outcome === 'stopped' || e.outcome === 'interrupted') return '■';
  if (e.startedAt && !e.endedAt) return '…';
  return '✓';
}

export function StepLog() {
  const [lines, setLines] = useState<LogEntry[]>([]);
  const L = useLabels('dashboard');

  useEffect(() => {
    const load = () =>
      void api.logs.list().then(({ entries }) => {
        // Only this run: from the latest "Workflow:" line onwards.
        const start = entries.map((e) => e.message.startsWith('Workflow:')).lastIndexOf(true);
        setLines(entries.slice(Math.max(start, 0)).filter(isStep));
      }, () => undefined);
    load();
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="gc-stack" style={{ gap: 4 }}>
      <strong>{L.progress}</strong>
      {lines.length === 0 && <div className="gc-text--muted">{L.starting}</div>}
      {lines.map((e) => (
        <div key={e.id} style={{ display: 'flex', gap: 8, fontSize: 13 }}>
          <span style={{ width: 14, textAlign: 'center' }}>{icon(e)}</span>
          <span>{e.message}</span>
        </div>
      ))}
    </div>
  );
}
