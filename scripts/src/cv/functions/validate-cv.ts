import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Checks the CV for factual consistency with the profile and required sections. */
export async function validateCv(_cv: T.CvDocument): Promise<T.CvDocument> {
  throw notImplemented('validateCv');
}
