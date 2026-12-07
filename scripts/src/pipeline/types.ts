import type { Logger } from '../shared';

export type StageName = 'job-search' | 'cv' | 'application';

export interface RunContext {
  runId: string;
  userId: string;
  logger: Logger;
  signal: AbortSignal;
}

/** Every stage is a pure input -> output unit so it can be run, retried and tested in isolation. */
export interface Stage<I, O> {
  name: StageName;
  run(input: I, ctx: RunContext): Promise<O>;
}
