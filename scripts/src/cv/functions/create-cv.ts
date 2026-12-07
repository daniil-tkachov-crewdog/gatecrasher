import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Builds a base CV from scratch out of the profile. */
export async function createCv(_profile: T.CandidateProfile, _template: T.CvTemplate): Promise<T.CvDocument> {
  throw notImplemented('createCv');
}
