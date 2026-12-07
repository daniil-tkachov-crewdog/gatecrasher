import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Parses raw pages into structured job postings. */
export async function extractJobPostings(_pages: T.RawPage[], _company: T.Company): Promise<T.JobPosting[]> {
  throw notImplemented('extractJobPostings');
}
