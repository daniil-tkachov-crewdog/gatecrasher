import { randomUUID } from 'node:crypto';
import type { Db } from '../../shared/db';
import type { CvFile, CvRetention, SaveCvInput } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Age limit of each "Keep CVs for" option; null = no age limit. */
export const CV_MAX_AGE_MS: Record<CvRetention, number | null> = {
  'after-application': null,
  '7d': 7 * DAY_MS,
  '14d': 14 * DAY_MS,
  '30d': 30 * DAY_MS,
  '3m': 91 * DAY_MS,
  '6m': 182 * DAY_MS,
};

/** "Fullname[-ID].pdf" with characters that are not allowed in file names removed. */
export function cvFileName(name: string, withId: boolean, id = randomUUID().slice(0, 8)): string {
  const base = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim().replace(/\s+/g, '-') || 'CV';
  return `${base}${withId ? `-${id}` : ''}.pdf`;
}

/**
 * Uploads the PDF to the 'cvs' bucket (<user_id>/<uuid>/<file name>) and lists it in public.cvs with its expiry
 * ("Keep CVs for"). Returns the stored CV. Throws on failure.
 */
export async function saveCv(db: Db, input: SaveCvInput): Promise<CvFile> {
  const fileName = cvFileName(input.name, input.idGeneration);
  const storagePath = `${input.userId}/${randomUUID()}/${fileName}`;
  const up = await db.storage.from('cvs').upload(storagePath, input.pdf, { contentType: 'application/pdf', upsert: false });
  if (up.error) throw new Error(`Could not upload the CV: ${up.error.message}`);
  const maxAge = CV_MAX_AGE_MS[input.retention];
  const { data, error } = await db
    .from('cvs')
    .insert({
      user_id: input.userId,
      kind: 'tailored',
      title: fileName,
      company_name: input.companyName ?? null,
      job_title: input.jobTitle ?? null,
      job_url: input.jobUrl,
      job_description: input.jobDescription,
      storage_path: storagePath,
      file_size_bytes: input.pdf.byteLength,
      expires_at: maxAge === null ? null : new Date(Date.now() + maxAge).toISOString(),
    })
    .select('id, created_at')
    .single();
  if (error) {
    await db.storage.from('cvs').remove([storagePath]);
    throw new Error(`Could not save the CV: ${error.message}`);
  }
  return { id: data.id as string, fileName, storagePath, jobDescription: input.jobDescription, jobUrl: input.jobUrl, createdAt: new Date(data.created_at as string).getTime() };
}
