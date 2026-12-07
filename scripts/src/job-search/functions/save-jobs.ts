import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Persists postings to Supabase. */
export async function saveJobs(_jobs: T.JobPosting[]): Promise<void> {
  throw notImplemented('saveJobs');
}
