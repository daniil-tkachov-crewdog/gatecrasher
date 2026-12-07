import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Assembles CV, cover letter and form answers. */
export async function prepareApplication(_job: T.JobPosting, _cv: T.CvDocument): Promise<T.ApplicationPayload> {
  throw notImplemented('prepareApplication');
}
