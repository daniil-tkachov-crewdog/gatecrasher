// /api/account — Account tab: Personal Information and Storage (CVs, reports, website accounts).
// Ported from Job Spammer core/account/personalInfoStore.ts, accountStore.ts, core/cv/cvLibrary.ts (list/read)
// and core/reports/reportStore.ts (list). Files live in the private 'cvs' / 'reports' buckets.
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { HttpError, userStore } from '../lib/store.js';
import { decryptSecret } from '@gatecrasher/scripts/shared';
import { config } from '../config.js';
import { workflow } from '../lib/workflow.js';
import { browserTab } from '../lib/browser-tab.js';
import { stripe, syncSubscription } from '../lib/billing.js';
import { toCvFile, toReport, toSiteAccount, type AccountRow, type CvRow, type ReportRow } from '../lib/rows.js';

/** Signed file links stay valid this long. */
const SIGNED_URL_SEC = 600;

export const accountRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', app.requireAuth);
  const db = () => app.supabase!;
  const uid = (req: FastifyRequest) => req.user!.id;

  // ---------- Account page: profile, plan, tokens, statistics ----------
  app.get('/overview', async (req) => {
    const id = uid(req);
    const [{ data: user, error }, { data: runs, error: runsError }] = await Promise.all([
      db().from('users').select('full_name, email, plan, tokens, subscription_paused_until, stripe_customer_id, subscription_current_period_end, subscription_cancel_at_period_end').eq('id', id).single(),
      db().from('workflow_runs').select('status, applications_submitted, applications_unsuccessful').eq('user_id', id),
    ]);
    if (error) throw error;
    if (runsError) throw runsError;
    const rows = (runs ?? []) as { status: string; applications_submitted: number; applications_unsuccessful: number }[];
    const pausedUntil = user.subscription_paused_until as string | null;
    return {
      name: user.full_name as string,
      email: user.email as string,
      plan: user.plan as 'free' | 'pro' | 'custom',
      tokens: user.tokens as number,
      pausedUntil: pausedUntil && new Date(pausedUntil).getTime() > Date.now() ? pausedUntil : null,
      billing: {
        hasCustomer: Boolean(user.stripe_customer_id),
        periodEnd: (user.subscription_current_period_end as string | null) ?? null,
        cancelAtPeriodEnd: Boolean(user.subscription_cancel_at_period_end),
      },
      stats: {
        workflows: rows.length,
        submitted: rows.reduce((n, r) => n + r.applications_submitted, 0),
        unsuccessful: rows.reduce((n, r) => n + r.applications_unsuccessful, 0),
        errors: rows.filter((r) => r.status === 'failed').length,
      },
    };
  });

  app.put('/name', async (req) => {
    const name = String((req.body as { name?: unknown } | null)?.name ?? '').trim();
    const { error } = await db().from('users').update({ full_name: name }).eq('id', uid(req));
    if (error) throw error;
    await db().auth.admin.updateUserById(uid(req), { user_metadata: { full_name: name } });
    return { name };
  });

  /** Pauses the Pro subscription for exactly one month: Stripe skips the next payment, Pro is off until it resumes. */
  app.post('/subscription/pause', async (req) => {
    const { data, error } = await db().from('users').select('plan, subscription_paused_until, stripe_subscription_id').eq('id', uid(req)).single();
    if (error) throw error;
    if (data.plan !== 'pro') throw new HttpError(400, 'Only a Pro subscription can be paused');
    const current = data.subscription_paused_until as string | null;
    if (current && new Date(current).getTime() > Date.now()) throw new HttpError(400, 'Your subscription is already paused');
    const until = new Date();
    until.setMonth(until.getMonth() + 1);
    if (data.stripe_subscription_id) {
      const sub = await stripe().subscriptions.update(data.stripe_subscription_id as string, {
        pause_collection: { behavior: 'void', resumes_at: Math.floor(until.getTime() / 1000) },
      });
      await syncSubscription(db(), sub);
      return { pausedUntil: until.toISOString() };
    }
    const { error: upError } = await db().from('users').update({ subscription_paused_until: until.toISOString() }).eq('id', uid(req));
    if (upError) throw upError;
    return { pausedUntil: until.toISOString() };
  });

  /** Deletes the account: stops the workflow, removes the user's files, then the auth user (all rows cascade). */
  app.delete('/', async (req) => {
    const id = uid(req);
    // A Pro subscription is cancelled first, so a deleted account is never charged again.
    const { data: billing } = await db().from('users').select('stripe_subscription_id').eq('id', id).single();
    if (billing?.stripe_subscription_id) {
      await stripe().subscriptions.cancel(billing.stripe_subscription_id as string).catch((err: { code?: string }) => {
        if (err.code !== 'resource_missing') throw err;
      });
    }
    await workflow.stop(db(), id).catch(() => undefined);
    browserTab.release(id);
    // Every file under the user's folder, sub-folders included (folders are listed with id null).
    const filesIn = async (bucket: string, folder: string): Promise<string[]> => {
      const out: string[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await db().storage.from(bucket).list(folder, { limit: 1000, offset });
        if (error) throw error;
        for (const f of data ?? []) {
          const path = `${folder}/${f.name}`;
          if (f.id) out.push(path);
          else out.push(...(await filesIn(bucket, path)));
        }
        if ((data?.length ?? 0) < 1000) return out;
      }
    };
    for (const bucket of ['cvs', 'reports']) {
      const paths = await filesIn(bucket, id);
      for (let i = 0; i < paths.length; i += 1000) {
        const { error } = await db().storage.from(bucket).remove(paths.slice(i, i + 1000));
        if (error) throw error;
      }
    }
    const { error } = await db().auth.admin.deleteUser(id);
    if (error) throw error;
    return { deleted: true };
  });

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
