// Admin panel API (/api/admin). One admin account, set by ADMIN_USERNAME / ADMIN_PASSWORD on the server.
// Login returns a signed, expiring token; every other route needs it as `Authorization: Bearer <token>`.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { config } from '../config.js';

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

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
      const { username = '', password = '' } = req.body ?? {};
      const ok = safeEqual(username, config.adminUsername) && safeEqual(password, config.adminPassword);
      if (!ok) {
        await new Promise((r) => setTimeout(r, 800)); // slows down guessing
        return reply.code(401).send({ error: 'Wrong username or password' });
      }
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

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  lastSignInAt: string | null;
  confirmed: boolean;
}
