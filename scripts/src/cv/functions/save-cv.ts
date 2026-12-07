import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Stores the CV record and PDF in Supabase Storage. */
export async function saveCv(_cv: T.CvDocument, _pdf: Uint8Array): Promise<T.CvDocument> {
  throw notImplemented('saveCv');
}
