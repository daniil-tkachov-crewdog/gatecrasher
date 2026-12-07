import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Resolves the company's official website domain. */
export async function resolveCompanyDomain(_company: Pick<T.Company, 'name'>): Promise<string> {
  throw notImplemented('resolveCompanyDomain');
}
