import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Removes duplicates and postings already stored. */
export async function dedupeJobs(_jobs: T.JobPosting[]): Promise<T.JobPosting[]> {
  throw notImplemented('dedupeJobs');
}
