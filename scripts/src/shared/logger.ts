export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface Logger {
  log(level: LogLevel, msg: string, ctx?: Record<string, unknown>): void;
  child(ctx: Record<string, unknown>): Logger;
}

/** Structured JSON logger. Swap the sink for Supabase/remote later. */
export function createLogger(base: Record<string, unknown> = {}): Logger {
  return {
    log(level, msg, ctx) {
      console[level === 'debug' ? 'log' : level](JSON.stringify({ ts: new Date().toISOString(), level, msg, ...base, ...ctx }));
    },
    child(ctx) {
      return createLogger({ ...base, ...ctx });
    },
  };
}
