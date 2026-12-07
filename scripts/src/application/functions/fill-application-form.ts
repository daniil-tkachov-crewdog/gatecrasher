import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Fills the web application form via browser automation. */
export async function fillApplicationForm(_method: Extract<T.ApplicationMethod, { kind: 'form' }>, _payload: T.ApplicationPayload): Promise<void> {
  throw notImplemented('fillApplicationForm');
}
