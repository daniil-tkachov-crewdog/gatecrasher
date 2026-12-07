// Auth for /api: verifies the Supabase access token (Authorization: Bearer <jwt>) and sets request.user.
// Routes opt in with `{ preHandler: app.requireAuth }`. Replaces Job Spammer's trusted local IPC.
import fp from 'fastify-plugin';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from '../config.js';

export interface AuthUser {
  id: string;
  email: string;
}

declare module 'fastify' {
  interface FastifyInstance {
    /** Service-role client, null when SUPABASE_URL / SUPABASE_SECRET_KEY are not set. */
    supabase: SupabaseClient | null;
    requireAuth: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  interface FastifyRequest {
    user: AuthUser | null;
  }
}

export const authPlugin = fp(async (app) => {
  const supabase =
    config.supabaseUrl && config.supabaseSecretKey
      ? createClient(config.supabaseUrl, config.supabaseSecretKey, { auth: { persistSession: false, autoRefreshToken: false } })
      : null;
  if (!supabase) app.log.warn('SUPABASE_URL / SUPABASE_SECRET_KEY not set: protected /api routes will return 503');

  app.decorate('supabase', supabase);
  app.decorateRequest('user', null);

  app.decorate('requireAuth', async (req: FastifyRequest, reply: FastifyReply) => {
    if (!supabase) return void reply.code(503).send({ error: 'Server auth is not configured' });
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    if (!token) return void reply.code(401).send({ error: 'Not signed in' });
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) return void reply.code(401).send({ error: 'Invalid or expired session' });
    req.user = { id: data.user.id, email: data.user.email ?? '' };
  });
});
