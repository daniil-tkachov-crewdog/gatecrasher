import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Finds the careers page on the company's own domain only. */
export async function discoverCareersPage(_company: T.Company): Promise<T.CareersPage | null> {
  throw notImplemented('discoverCareersPage');
}
