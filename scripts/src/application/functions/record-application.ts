import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Persists the application status to Supabase. */
export async function recordApplication(_application: T.Application): Promise<void> {
  throw notImplemented('recordApplication');
}
