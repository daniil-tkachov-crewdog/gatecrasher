import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Submits and confirms the application. */
export async function submitApplication(_method: T.ApplicationMethod, _payload: T.ApplicationPayload): Promise<T.SubmissionReceipt> {
  throw notImplemented('submitApplication');
}
