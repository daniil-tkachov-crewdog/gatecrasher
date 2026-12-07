import { notImplemented } from '../shared';
import type { RunContext } from './types';

/** Runs job-search -> cv -> application, checkpointing each stage's output to Supabase so runs can resume. */
export async function runPipeline(_ctx: RunContext): Promise<void> {
  throw notImplemented('runPipeline');
}
