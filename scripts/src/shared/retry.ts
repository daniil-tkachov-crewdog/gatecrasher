import { PipelineError } from './errors';

export interface RetryOptions {
  attempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

const DEFAULTS: RetryOptions = { attempts: 3, baseDelayMs: 500, maxDelayMs: 10_000 };

/** Retries only errors marked retryable, with exponential backoff and jitter. */
export async function withRetry<T>(fn: () => Promise<T>, opts: Partial<RetryOptions> = {}): Promise<T> {
  const { attempts, baseDelayMs, maxDelayMs } = { ...DEFAULTS, ...opts };
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const retryable = e instanceof PipelineError && e.retryable;
      if (!retryable || i >= attempts) throw e;
      const delay = Math.min(maxDelayMs, baseDelayMs * 2 ** (i - 1)) * (0.5 + Math.random() / 2);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}
