import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Determines how to apply on the company's own site (form, email, account). */
export async function detectApplicationMethod(_job: T.JobPosting): Promise<T.ApplicationMethod> {
  throw notImplemented('detectApplicationMethod');
}
