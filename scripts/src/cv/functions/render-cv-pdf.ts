import { notImplemented } from '../../shared';
import type * as T from '../types';

/** Renders the CV to PDF. */
export async function renderCvPdf(_cv: T.CvDocument, _template: T.CvTemplate): Promise<Uint8Array> {
  throw notImplemented('renderCvPdf');
}
