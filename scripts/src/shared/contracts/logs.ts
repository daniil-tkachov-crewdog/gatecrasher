// Logs rows (Supabase `logs` table) → LogEntry for the Logs tab. Browser-safe: used by the server and by Realtime in the web app.
import type { LogEntry, LogType, TaskOutcome } from './types';

/** Details longer than this are cut in the list; the full text is loaded when the user opens it. */
export const LOG_PREVIEW_CHARS = 300;

export interface LogRow {
  id: number | string;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  context: { type?: LogType; details?: string; startedAt?: number; endedAt?: number; outcome?: TaskOutcome } | null;
  created_at: string;
}

export const LOG_TYPES: LogType[] = ['system', 'search', 'link', 'data', 'ai', 'ai-match', 'cv', 'action-required', 'apply', 'error'];

/** Light copy for the list: long details are cut to a preview. */
export function logRowToEntry(r: LogRow): LogEntry {
  const c = r.context ?? {};
  const type: LogType = c.type && LOG_TYPES.includes(c.type) ? c.type : r.level === 'error' ? 'error' : 'system';
  const e: LogEntry = { id: String(r.id), timestamp: new Date(r.created_at).getTime(), type, message: r.message };
  if (c.details) {
    e.details = c.details.length > LOG_PREVIEW_CHARS ? c.details.slice(0, LOG_PREVIEW_CHARS) : c.details;
    if (c.details.length > LOG_PREVIEW_CHARS) e.detailsTruncated = true;
  }
  if (c.startedAt) e.startedAt = c.startedAt;
  if (c.endedAt) e.endedAt = c.endedAt;
  if (c.outcome) e.outcome = c.outcome;
  return e;
}
