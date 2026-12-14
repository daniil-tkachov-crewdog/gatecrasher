// One log row: time, colored type label + icon, message, optional details and — for timed tasks — a live duration.
// Ported from Job Spammer ui/features/logs/LogItem.tsx.
import { useEffect, useState } from 'react';
import type { LogEntry, LogType, TaskOutcome } from '@gatecrasher/scripts/contracts';
import { api } from '../../../lib/api';
import { useLabels } from '../../../lib/ui';
import type { UiLabels } from '@gatecrasher/scripts/contracts';

type Key = keyof UiLabels<'logs'>;

export const TYPE_STYLE: Record<LogType, { label: Key; color: string }> = {
  system: { label: 'typeSystem', color: 'var(--muted)' },
  search: { label: 'typeSearch', color: 'var(--text)' },
  link: { label: 'typeLink', color: 'var(--text)' },
  data: { label: 'typeData', color: 'var(--text)' },
  ai: { label: 'typeAi', color: 'var(--text)' },
  'ai-match': { label: 'typeAiMatch', color: 'var(--text)' },
  cv: { label: 'typeCv', color: 'var(--success)' },
  'action-required': { label: 'typeActionRequired', color: 'var(--warning)' },
  apply: { label: 'typeApply', color: 'var(--text)' },
  error: { label: 'typeError', color: 'var(--danger)' },
};

const OUTCOME: Record<TaskOutcome, { label: Key; color: string }> = {
  done: { label: 'took', color: 'var(--success)' },
  failed: { label: 'failedAfter', color: 'var(--danger)' },
  stopped: { label: 'stoppedAfter', color: 'var(--muted)' },
  interrupted: { label: 'interrupted', color: 'var(--muted)' },
};

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

/** Live "12s" counter while the task runs; final duration once it ends. */
function Duration({ entry }: { entry: LogEntry }) {
  const running = !entry.endedAt && !entry.outcome;
  const [now, setNow] = useState(Date.now());
  const L = useLabels('logs');
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);

  if (!entry.startedAt) return null;
  if (running) return <span className="gc-log__duration gc-log__duration--live">{L.running} · {formatDuration(now - entry.startedAt)}</span>;
  const o = OUTCOME[entry.outcome ?? 'done'];
  return (
    <span className="gc-log__duration" style={{ color: o.color }}>
      {L[o.label]}{entry.endedAt ? ` ${formatDuration(entry.endedAt - entry.startedAt)}` : ''}
    </span>
  );
}

/** Details text; a cut preview gets "Show more", which loads the full text. */
function Details({ entry }: { entry: LogEntry }) {
  const [full, setFull] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const L = useLabels('logs');
  if (!entry.details) return null;
  const toggle = async () => {
    if (!open && full === null) setFull(await api.logs.details(entry.id).catch(() => entry.details ?? ''));
    setOpen(!open);
  };
  return (
    <>
      <p className="gc-log__details">
        {open && full !== null ? full : entry.details}
        {entry.detailsTruncated && !open && '…'}
      </p>
      {entry.detailsTruncated && (
        <button type="button" className="gc-link-btn gc-log__more" onClick={() => void toggle()}>{open ? L.showLess : L.showMore}</button>
      )}
    </>
  );
}

export function LogItem({ entry }: { entry: LogEntry }) {
  const t = TYPE_STYLE[entry.type];
  const L = useLabels('logs');
  return (
    <li className="gc-log">
      <time className="gc-log__time">{new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
      <span className="gc-log__type" style={{ color: t.color }}>{L[t.label]}</span>
      <div className="gc-log__body">
        <p className="gc-log__message">{entry.message}</p>
        <Duration entry={entry} />
        <Details entry={entry} />
      </div>
    </li>
  );
}
