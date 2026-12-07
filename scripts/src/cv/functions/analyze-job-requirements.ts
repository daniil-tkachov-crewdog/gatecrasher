import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Extracts skills, keywords and requirements from a posting. */
export async function analyzeJobRequirements(_job: T.JobPosting): Promise<T.JobRequirements> {
  throw notImplemented('analyzeJobRequirements');
}
