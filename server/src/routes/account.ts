// /api/account — Account tab: Personal Information and Storage (CVs, reports, website accounts).
// Ported from Job Spammer core/account/personalInfoStore.ts, accountStore.ts, core/cv/cvLibrary.ts (list/read)
// and core/reports/reportStore.ts (list). Files live in the private 'cvs' / 'reports' buckets.
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { HttpError, userStore } from '../lib/store.js';
import { decryptSecret } from '@gatecrasher/scripts/shared';
import { config } from '../config.js';
import { toCvFile, toReport, toSiteAccount, type AccountRow, type CvRow, type ReportRow } from '../lib/rows.js';

/** Signed file links stay valid this long. */
const SIGNED_URL_SEC = 600;

export const accountRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', app.requireAuth);
  const db = () => app.supabase!;
  const uid = (req: FastifyRequest) => req.user!.id;

  // ---------- Personal Information ----------
  app.get('/personal-info', async (req) => userStore(db(), uid(req)).get('personal_info'));

  app.put('/personal-info', async (req) => {
    const s = userStore(db(), uid(req));
    const saved = await s.put('personal_info', req.body);
    const filled = Object.values(saved).filter(Boolean).length;
    await s.log('Personal information saved', `${filled} of ${Object.keys(saved).length} fields filled`);
    return saved;
  });

  // ---------- Storage ----------
  app.get('/storage/cvs', async (req) => {
    const { data, error } = await db()
      .from('cvs')
      .select('id, title, job_url, job_description, storage_path, created_at')
      .eq('user_id', uid(req))
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data as CvRow[]).map(toCvFile);
  });

  /** Short-lived link to open a CV PDF in the browser. */
  app.get<{ Params: { id: string } }>('/storage/cvs/:id/url', async (req, reply) => {
    const { data: row, error } = await db().from('cvs').select('storage_path').eq('user_id', uid(req)).eq('id', req.params.id).maybeSingle();
    if (error) throw error;
    if (!row) return reply.code(404).send({ error: 'CV not found' });
    const signed = await db().storage.from('cvs').createSignedUrl(row.storage_path as string, SIGNED_URL_SEC);
    if (signed.error) return reply.code(404).send({ error: 'Could not open the file. It may have been deleted.' });
    return { url: signed.data.signedUrl };
  });

  app.get('/storage/reports', async (req) => {
    const { data, error } = await db()
      .from('reports')
      .select('id, title, summary, storage_path, finished_at, created_at')
      .eq('user_id', uid(req))
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data as ReportRow[]).map(toReport).sort((a, b) => b.finishedAt - a.finishedAt);
  });

  app.get('/storage/accounts', async (req) => {
    const { data, error } = await db()
      .from('website_accounts')
      .select('website_domain, login_url, login_email, last_status, created_at, last_used_at, password_ciphertext')
      .eq('user_id', uid(req));
    if (error) throw error;
    return (data as AccountRow[]).map(toSiteAccount).sort((a, b) => b.lastUsedAt - a.lastUsedAt);
  });

  /** The saved password of one website account (shown when the user clicks "Show"). */
  app.post('/storage/accounts/password', async (req) => {
    const b = (req.body ?? {}) as { domain?: unknown; email?: unknown };
    const { data, error } = await db()
      .from('website_accounts')
      .select('password_ciphertext')
      .eq('user_id', uid(req))
      .eq('website_domain', String(b.domain ?? ''))
      .eq('login_email', String(b.email ?? ''))
      .maybeSingle();
    if (error) throw error;
    const cipher = (data as { password_ciphertext?: string | null } | null)?.password_ciphertext;
    if (!cipher) throw new HttpError(404, 'No password saved for this account');
    if (!config.encryptionKey) throw new HttpError(503, 'ENCRYPTION_KEY is not set on the server');
    return { password: decryptSecret(cipher, config.encryptionKey) };
  });
};
