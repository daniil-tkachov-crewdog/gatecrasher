// /api/cv — CV tab: the user's own uploaded CV (PDF or DOCX), stored in the 'cvs' bucket as a row of kind 'base' (only
// one is kept; its text is saved in cv_profile.cvText), and the "Customise CV" switch + CV style.
// Generated CVs are listed under /api/account/storage/cvs.
import { randomUUID } from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { resolveSection } from '@gatecrasher/scripts/settings';
import { extractCvText } from '@gatecrasher/scripts/cv';
import { userStore } from '../lib/store.js';
import { toCvFile, type CvRow } from '../lib/rows.js';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const PDF = 'application/pdf';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const CV_COLUMNS = 'id, title, job_url, job_description, storage_path, created_at';

/** Content type from the file's own bytes and extension; null if it is not a PDF or DOCX. */
function detectType(name: string, body: Buffer): string | null {
  if (/\.pdf$/i.test(name) && body.subarray(0, 5).toString('latin1') === '%PDF-') return PDF;
  if (/\.docx$/i.test(name) && body.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) return DOCX;
  return null;
}

/** File name safe for a storage path. */
const safeName = (name: string) => name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim().replace(/\s+/g, '-') || 'CV';

export const cvRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', app.requireAuth);

  app.get('/profile', async (req) => userStore(app.supabase!, req.user!.id).get('cv_profile'));

  /** Saves the "Customise CV" switch and the CV style; the CV text only changes with an upload. */
  app.put('/profile', async (req) => {
    const s = userStore(app.supabase!, req.user!.id);
    const current = await s.get('cv_profile');
    const sent = resolveSection('cv_profile', req.body);
    const saved = await s.put('cv_profile', { ...current, customizeCv: sent.customizeCv, cvStyle: sent.cvStyle });
    await s.log('CV settings saved', `Customise CV ${saved.customizeCv ? 'on' : 'off'}, style ${saved.cvStyle}`);
    return saved;
  });

  // ---------- Uploaded CV ----------
  app.addContentTypeParser([PDF, DOCX, 'application/octet-stream'], { parseAs: 'buffer', bodyLimit: MAX_UPLOAD_BYTES }, (_req, body, done) => done(null, body));

  /** The user's uploaded CV, or null. */
  app.get('/upload', async (req) => {
    const { data, error } = await app.supabase!.from('cvs').select(CV_COLUMNS).eq('user_id', req.user!.id).eq('kind', 'base')
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    return data ? toCvFile(data as CvRow) : null;
  });

  /** Saves the uploaded CV (raw file body, name in X-File-Name) and deletes the previous one. */
  app.put('/upload', { bodyLimit: MAX_UPLOAD_BYTES }, async (req, reply) => {
    const db = app.supabase!;
    const userId = req.user!.id;
    const header = req.headers['x-file-name'];
    const name = typeof header === 'string' ? safeName(decodeURIComponent(header)) : '';
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) return reply.code(400).send({ error: 'No file received' });
    const contentType = detectType(name, body);
    if (!contentType) return reply.code(400).send({ error: 'Only PDF or DOCX files are allowed' });

    const { data: previous, error: prevError } = await db.from('cvs').select('id, storage_path').eq('user_id', userId).eq('kind', 'base');
    if (prevError) throw prevError;

    const storagePath = `${userId}/uploaded/${randomUUID()}/${name}`;
    const up = await db.storage.from('cvs').upload(storagePath, body, { contentType, upsert: false });
    if (up.error) throw new Error(`Could not upload the CV: ${up.error.message}`);
    const { data, error } = await db.from('cvs')
      .insert({ user_id: userId, kind: 'base', title: name, storage_path: storagePath, file_size_bytes: body.length, expires_at: null })
      .select(CV_COLUMNS).single();
    if (error) {
      await db.storage.from('cvs').remove([storagePath]);
      throw new Error(`Could not save the CV: ${error.message}`);
    }

    // Its text, for AI (CV customisation, form filling, cover letters). A file with no readable text is still kept.
    let cvText = '';
    try {
      cvText = await extractCvText(body, contentType);
    } catch (err) {
      req.log.warn({ err }, 'Could not read the uploaded CV text');
    }
    const store = userStore(db, userId);
    await store.put('cv_profile', { ...(await store.get('cv_profile')), cvText });

    const old = (previous ?? []) as { id: string; storage_path: string }[];
    if (old.length) {
      await db.storage.from('cvs').remove(old.map((r) => r.storage_path));
      const { error: delError } = await db.from('cvs').delete().eq('user_id', userId).in('id', old.map((r) => r.id));
      if (delError) throw delError;
    }
    await store.log('CV uploaded', `${old.length ? `${name} (replaced the previous CV)` : name}\n${cvText ? `${cvText.length} characters of text read` : 'No text could be read from the file'}`);
    return { ...toCvFile(data as CvRow), hasText: !!cvText };
  });
};
