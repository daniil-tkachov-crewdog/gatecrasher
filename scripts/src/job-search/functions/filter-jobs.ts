import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Keeps postings matching the search criteria. */
export async function filterJobs(_jobs: T.JobPosting[], _criteria: T.SearchCriteria): Promise<T.JobPosting[]> {
  throw notImplemented('filterJobs');
}
