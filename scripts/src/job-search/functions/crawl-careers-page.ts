import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Fetches all listing pages (pagination, dynamic rendering) within the company domain. */
export async function crawlCareersPage(_page: T.CareersPage): Promise<T.RawPage[]> {
  throw notImplemented('crawlCareersPage');
}
