// One log row: time, colored type label + icon, message, optional details and — for timed tasks — a live duration.
// Ported from Job Spammer ui/features/logs/LogItem.tsx.
import { useEffect, useState } from 'react';
import type { LogEntry, LogType, TaskOutcome } from '@gatecrasher/scripts/contracts';
import { api } from '../../../lib/api';

export const TYPE_STYLE: Record<LogType, { label: string; icon: string; color: string }> = {
  system: { label: 'System', icon: 'ℹ', color: 'var(--muted)' },
  search: { label: 'Search', icon: '⌕', color: '#38bdf8' },
  link: { label: 'Link', icon: '🔗', color: '#818cf8' },
  data: { label: 'Data', icon: '▤', color: '#2dd4bf' },
  ai: { label: 'AI', icon: '✦', color: '#a78bfa' },
  'ai-match': { label: 'AI match', icon: '◎', color: '#e879f9' },
  cv: { label: 'CV used', icon: '▧', color: 'var(--success)' },
  'action-required': { label: 'Action required', icon: '⚠', color: 'var(--warning)' },
  apply: { label: 'Apply', icon: '➤', color: '#fb923c' },
  error: { label: 'Error', icon: '✕', color: 'var(--danger)' },
};

const OUTCOME: Record<TaskOutcome, { label: string; color: string }> = {
  done: { label: 'took', color: 'var(--success)' },
  failed: { label: 'failed after', color: 'var(--danger)' },
  stopped: { label: 'stopped after', color: 'var(--muted)' },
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
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);

  if (!entry.startedAt) return null;
  if (running) return <span className="gc-log__duration gc-log__duration--live">⏱ {formatDuration(now - entry.startedAt)}</span>;
  const o = OUTCOME[entry.outcome ?? 'done'];
  return (
    <span className="gc-log__duration" style={{ color: o.color }}>
      ⏱ {o.label}{entry.endedAt ? ` ${formatDuration(entry.endedAt - entry.startedAt)}` : ''}
    </span>
  );
}

/** Details text; a cut preview gets "Show more", which loads the full text. */
function Details({ entry }: { entry: LogEntry }) {
  const [full, setFull] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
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
        <button type="button" className="gc-link-btn gc-log__more" onClick={() => void toggle()}>{open ? 'Show less' : 'Show more'}</button>
      )}
    </>
  );
}

export function LogItem({ entry }: { entry: LogEntry }) {
  const t = TYPE_STYLE[entry.type];
  const tone = entry.type === 'action-required' ? 'gc-log--warning' : entry.type === 'error' ? 'gc-log--danger' : '';
  return (
    <li className={`gc-log ${tone}`}>
      <time className="gc-log__time">{new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
      <span className="gc-log__icon" style={{ color: t.color }}>{t.icon}</span>
      <div className="gc-log__body">
        <div className="gc-log__head">
          <span className="gc-log__type" style={{ color: t.color }}>{t.label}</span>
          <Duration entry={entry} />
        </div>
        <p className="gc-log__message">{entry.message}</p>
        <Details entry={entry} />
      </div>
    </li>
  );
}
