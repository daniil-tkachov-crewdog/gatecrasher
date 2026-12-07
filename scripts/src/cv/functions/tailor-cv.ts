import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Customizes an existing CV for a specific job. */
export async function tailorCv(_base: T.CvDocument, _requirements: T.JobRequirements): Promise<T.CvDocument> {
  throw notImplemented('tailorCv');
}
