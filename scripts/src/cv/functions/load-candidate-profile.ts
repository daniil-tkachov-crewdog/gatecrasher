import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Loads the candidate's profile data from Supabase. */
export async function loadCandidateProfile(_candidateId: string): Promise<T.CandidateProfile> {
  throw notImplemented('loadCandidateProfile');
}
