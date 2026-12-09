// Admin panel API (/api/admin). One admin account, set by ADMIN_USERNAME / ADMIN_PASSWORD on the server.
// Login returns a signed, expiring token; every other route needs it as `Authorization: Bearer <token>`.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { config } from '../config.js';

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

  app.get('/users', { preHandler: requireAdmin }, async (_req, reply) => {
    if (!app.supabase) return reply.code(503).send({ error: 'Supabase is not configured on the server' });
    const users: AdminUser[] = [];
    for (let page = 1; ; page++) {
      const { data, error } = await app.supabase.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      for (const u of data.users) {
        users.push({
          id: u.id,
          email: u.email ?? '',
          name: (u.user_metadata?.full_name as string | undefined) ?? '',
          plan: planOf(u.app_metadata?.plan),
          createdAt: u.created_at,
          lastSignInAt: u.last_sign_in_at ?? null,
          confirmed: Boolean(u.email_confirmed_at),
        });
      }
      if (data.users.length < 1000) break;
    }
    return users;
  });
};

/** Account status, kept in the user's Supabase app_metadata.plan (server-set only). Missing = freemium. */
export type UserPlan = 'freemium' | 'pro' | 'custom';
const planOf = (v: unknown): UserPlan => (v === 'pro' || v === 'custom' ? v : 'freemium');

export interface AdminUser {
  id: string;
  plan: UserPlan;
  email: string;
  name: string;
  createdAt: string;
  lastSignInAt: string | null;
  confirmed: boolean;
}
