// Admin panel API (/api/admin). One admin account, set by ADMIN_USERNAME / ADMIN_PASSWORD on the server.
// Login returns a signed, expiring token; every other route needs it as `Authorization: Bearer <token>`.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { checkAiKey, checkGeminiKey, maskSecret, type AiConnectionStatus } from '@gatecrasher/scripts/shared';
import { GEMINI_MODELS, WEB_SEARCH_MODELS } from '@gatecrasher/scripts/contracts';
import { config } from '../config.js';
import { ADMIN_STEPS, STEP_SCRIPTS, getStepScripts, getStepSettings, saveStepScript, saveStepSettings, saveUiPage, uiConfig, type AdminStep } from '../lib/admin-store.js';
import { UI_PAGE_IDS, type UiPageId } from '@gatecrasher/scripts/contracts';

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

// Login lockout: every 3 failed attempts in a row block the login for 15 min, then 1 h, then 3 h (and 3 h from then on).
// A successful login resets it. Kept in memory, so a server restart also resets it.
const MAX_FAILS = 3;
const BLOCKS_MS = [15 * 60 * 1000, 60 * 60 * 1000, 3 * 60 * 60 * 1000];
const lockout = { fails: 0, blocks: 0, blockedUntil: 0 };

const configured = () => Boolean(config.adminUsername && config.adminPassword);

/** Signing key: changes when the admin password changes, so old tokens stop working. */
const signingKey = () => createHmac('sha256', `${config.encryptionKey}|${config.adminPassword}`).update('gatecrasher-admin').digest();

const sign = (payload: string) => createHmac('sha256', signingKey()).update(payload).digest('base64url');

function safeEqual(a: string, b: string): boolean {
  const ha = createHmac('sha256', 'cmp').update(a).digest();
  const hb = createHmac('sha256', 'cmp').update(b).digest();
  return timingSafeEqual(ha, hb);
}

function issueToken(): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ u: config.adminUsername, exp: expiresAt })).toString('base64url');
  return { token: `${payload}.${sign(payload)}`, expiresAt };
}

function verifyToken(token: string): boolean {
  const [payload, sig] = token.split('.');
  if (!payload || !sig || !safeEqual(sig, sign(payload))) return false;
  try {
    const { u, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { u: string; exp: number };
    return u === config.adminUsername && exp > Date.now();
  } catch {
    return false;
  }
}

function blockedError() {
  const mins = Math.ceil((lockout.blockedUntil - Date.now()) / 60000);
  const wait = mins >= 60 ? `${Math.floor(mins / 60)} h${mins % 60 ? ` ${mins % 60} min` : ''}` : `${mins} min`;
  return { error: `Too many failed attempts. Login is blocked, try again in ${wait}.`, blockedUntil: lockout.blockedUntil };
}

export const adminRoutes: FastifyPluginAsync = async (app) => {
  const requireAdmin = async (req: FastifyRequest, reply: FastifyReply) => {
    if (!configured()) return void reply.code(503).send({ error: 'Admin login is not configured' });
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    if (!token || !verifyToken(token)) return void reply.code(401).send({ error: 'Not signed in' });
  };

  app.post<{ Body: { username?: string; password?: string } }>(
    '/login',
    async (req, reply) => {
      if (!configured()) return reply.code(503).send({ error: 'Admin login is not configured' });
      if (lockout.blockedUntil > Date.now()) return reply.code(429).send(blockedError());
      const { username = '', password = '' } = req.body ?? {};
      const ok = safeEqual(username, config.adminUsername) && safeEqual(password, config.adminPassword);
      if (!ok) {
        await new Promise((r) => setTimeout(r, 800)); // slows down guessing
        if (++lockout.fails >= MAX_FAILS) {
          lockout.blockedUntil = Date.now() + BLOCKS_MS[Math.min(lockout.blocks, BLOCKS_MS.length - 1)]!;
          lockout.blocks++;
          lockout.fails = 0;
          return reply.code(429).send(blockedError());
        }
        const left = MAX_FAILS - lockout.fails;
        return reply.code(401).send({ error: `Wrong username or password. ${left} attempt${left === 1 ? '' : 's'} left.` });
      }
      Object.assign(lockout, { fails: 0, blocks: 0, blockedUntil: 0 });
      return issueToken();
    },
  );

  app.get('/me', { preHandler: requireAdmin }, async () => ({ username: config.adminUsername }));

  /** The server's AI keys (AI_API_KEY, GEMINI_API_KEY) as the admin sees them: masked, with the last check. */
  type KeyCheck = { status: AiConnectionStatus; message: string; models: string[] };
  let aiCheck: KeyCheck | null = null;
  let geminiCheck: KeyCheck | null = null;
  const keyInfo = (key: string, check: KeyCheck | null) => ({
    keySet: !!key,
    maskedKey: key ? maskSecret(key) : '',
    status: key ? (check?.status ?? 'unverified') : ('missing' as AiConnectionStatus),
    message: check?.message ?? '',
  });
  const aiInfo = () => ({
    ...keyInfo(config.aiApiKey, aiCheck),
    gemini: keyInfo(config.geminiApiKey, geminiCheck),
    // OpenAI models first, then Gemini models (the model chooser splits them by the GPT / Gemini switch).
    models: [...(aiCheck?.models.length ? aiCheck.models : WEB_SEARCH_MODELS), ...(geminiCheck?.models.length ? geminiCheck.models : GEMINI_MODELS)],
  });
  app.get('/ai', { preHandler: requireAdmin }, async () => aiInfo());
  app.post('/ai/check', { preHandler: requireAdmin }, async () => {
    [aiCheck, geminiCheck] = await Promise.all([checkAiKey(config.aiApiKey), checkGeminiKey(config.geminiApiKey)]);
    return aiInfo();
  });

  const stepOf = (req: FastifyRequest<{ Params: { step: string } }>, reply: FastifyReply): AdminStep | null => {
    if (!app.supabase) return void reply.code(503).send({ error: 'Supabase is not configured on the server' }), null;
    const step = req.params.step as AdminStep;
    if (!ADMIN_STEPS.includes(step)) return void reply.code(404).send({ error: 'Unknown step' }), null;
    return step;
  };

  app.get<{ Params: { step: string } }>('/workflow/:step/settings', { preHandler: requireAdmin }, async (req, reply) => {
    const step = stepOf(req, reply);
    return step && getStepSettings(app.supabase!, step);
  });

  app.put<{ Params: { step: string } }>('/workflow/:step/settings', { preHandler: requireAdmin }, async (req, reply) => {
    const step = stepOf(req, reply);
    return step && saveStepSettings(app.supabase!, step, req.body);
  });

  app.get<{ Params: { step: string } }>('/workflow/:step/scripts', { preHandler: requireAdmin }, async (req, reply) => {
    const step = stepOf(req, reply);
    return step && getStepScripts(app.supabase!, step);
  });

  app.put<{ Params: { step: string }; Body: { path?: string; code?: string } }>('/workflow/:step/scripts', { preHandler: requireAdmin }, async (req, reply) => {
    const step = stepOf(req, reply);
    if (!step) return;
    const { path = '', code } = req.body ?? {};
    if (!STEP_SCRIPTS[step].includes(path) || typeof code !== 'string') return reply.code(400).send({ error: 'Invalid script' });
    return saveStepScript(app.supabase!, step, path, code);
  });

  // Admin → UI: the whole website config, and saving one page (hidden flag + content; content null = defaults).
  app.get('/ui', { preHandler: requireAdmin }, async () => uiConfig(app.supabase ?? undefined));

  app.put<{ Params: { id: string }; Body: { hidden?: boolean; content?: unknown } }>('/ui/pages/:id', { preHandler: requireAdmin, bodyLimit: 2 * 1024 * 1024 }, async (req, reply) => {
    if (!app.supabase) return reply.code(503).send({ error: 'Supabase is not configured on the server' });
    const id = req.params.id as UiPageId;
    if (!UI_PAGE_IDS.includes(id)) return reply.code(404).send({ error: 'Unknown page' });
    return saveUiPage(app.supabase, id, req.body ?? {});
  });

  app.get('/users', { preHandler: requireAdmin }, async (_req, reply) => {
    if (!app.supabase) return reply.code(503).send({ error: 'Supabase is not configured on the server' });
    const users: AdminUser[] = [];
    const plans = new Map<string, unknown>();
    const { data: rows } = await app.supabase.from('users').select('id, plan');
    for (const r of rows ?? []) plans.set(r.id as string, r.plan);
    // Applications submitted with the extension this calendar month (UTC).
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const used = new Map<string, number>();
    const { data: subs } = await app.supabase.from('extension_submissions').select('user_id').gte('created_at', monthStart).limit(100000);
    for (const r of subs ?? []) used.set(r.user_id as string, (used.get(r.user_id as string) ?? 0) + 1);
    for (let page = 1; ; page++) {
      const { data, error } = await app.supabase.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      for (const u of data.users) {
        users.push({
          id: u.id,
          email: u.email ?? '',
          name: (u.user_metadata?.full_name as string | undefined) ?? '',
          plan: planOf(plans.get(u.id)),
          submittedThisMonth: used.get(u.id) ?? 0,
          createdAt: u.created_at,
          lastSignInAt: u.last_sign_in_at ?? null,
          confirmed: Boolean(u.email_confirmed_at),
        });
      }
      if (data.users.length < 1000) break;
    }
    return users;
  });

  /** Sets a user's plan (no payment provider yet: Pro is switched on here by hand). */
  app.put<{ Params: { id: string }; Body: { plan?: string } }>('/users/:id/plan', { preHandler: requireAdmin }, async (req, reply) => {
    if (!app.supabase) return reply.code(503).send({ error: 'Supabase is not configured on the server' });
    const plan = req.body?.plan === 'pro' ? 'pro' : req.body?.plan === 'freemium' ? 'free' : null;
    if (!plan) return reply.code(400).send({ error: 'Invalid plan' });
    const { error } = await app.supabase.from('users').update({ plan }).eq('id', req.params.id);
    if (error) throw error;
    return { plan: planOf(plan) };
  });
};

/** Account status from public.users.plan ('free' | 'pro' | 'custom'). Missing = freemium. */
export type UserPlan = 'freemium' | 'pro' | 'custom';
const planOf = (v: unknown): UserPlan => (v === 'pro' || v === 'custom' ? v : 'freemium');

export interface AdminUser {
  id: string;
  plan: UserPlan;
  /** Applications submitted with the extension this month. */
  submittedThisMonth: number;
  email: string;
  name: string;
  createdAt: string;
  lastSignInAt: string | null;
  confirmed: boolean;
}
