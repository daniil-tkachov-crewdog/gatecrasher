// Logs tab writer (server side). Ported from Job Spammer core/logs/logStore.ts: plain lines and timed tasks.
// A timed task's row is updated when it ends (Realtime sends the update to the browser). Tasks still open in
// memory are "running"; an open task not in memory (server restarted) is shown as interrupted.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LogType, TaskOutcome } from '@gatecrasher/scripts/contracts';

type Level = 'info' | 'warn' | 'error';

export interface LogTask {
  id: string | null;
  /** Stamps the end time. Optional new message/details replace the current ones. No-op if already ended. */
  end(outcome?: TaskOutcome, update?: { message?: string; details?: string }): Promise<void>;
}

/** Ids of timed tasks running in this process. */
export const runningTasks = new Set<string>();

const levelOf = (type: LogType): Level => (type === 'error' ? 'error' : type === 'action-required' ? 'warn' : 'info');

export function logger(db: SupabaseClient, userId: string, runId?: string) {
  const insert = async (type: LogType, message: string, details?: string, timed = false): Promise<string | null> => {
    const context: Record<string, unknown> = { type };
    if (details) context.details = details;
    if (timed) context.startedAt = Date.now();
    const { data, error } = await db
      .from('logs')
      .insert({ user_id: userId, level: levelOf(type), message, context, ...(runId ? { run_id: runId } : {}) })
      .select('id')
      .single();
    return error ? null : String(data.id);
  };

  return {
    /** Adds a line. Never throws. */
    async add(type: LogType, message: string, details?: string): Promise<void> {
      await insert(type, message, details).catch(() => null);
    },

    /** Adds a timed entry; the browser counts its duration live until `end()`. Never throws. */
    async task(type: LogType, message: string, details?: string): Promise<LogTask> {
      const id = await insert(type, message, details, true).catch(() => null);
      if (id) runningTasks.add(id);
      let ended = false;
      return {
        id,
        async end(outcome = 'done', update) {
          if (ended || !id) return;
          ended = true;
          runningTasks.delete(id);
          const { data } = await db.from('logs').select('context, message').eq('id', id).maybeSingle();
          const context: Record<string, unknown> = { ...((data?.context as Record<string, unknown>) ?? {}), endedAt: Date.now(), outcome };
          if (update?.details !== undefined) context.details = update.details;
          await db
            .from('logs')
            .update({ context, message: update?.message ?? data?.message, ...(outcome === 'failed' ? { level: 'error' } : {}) })
            .eq('id', id)
            .then(() => undefined, () => undefined);
        },
      };
    },
  };
}

export type Logger = ReturnType<typeof logger>;
