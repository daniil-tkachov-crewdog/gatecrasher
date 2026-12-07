import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Sends the application by email. */
export async function sendEmailApplication(_method: Extract<T.ApplicationMethod, { kind: 'email' }>, _payload: T.ApplicationPayload): Promise<T.SubmissionReceipt> {
  throw notImplemented('sendEmailApplication');
}
