import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import rateLimit from '@fastify/rate-limit';
import helmet from '@fastify/helmet';
import { helmetOptions } from './lib/security-headers.js';
import { config } from './config.js';
import { apiRoutes } from './routes/api.js';
import { authPlugin } from './plugins/auth.js';
import { failInterruptedRuns } from './lib/workflow.js';
import { startMemoryGuard } from './lib/memory-guard.js';

export async function buildApp() {
  const app = Fastify({ logger: { level: config.logLevel }, trustProxy: true });

  // Security headers on every response (CSP, no framing, HSTS, nosniff).
  await app.register(helmet, helmetOptions());
  await app.register(authPlugin);
  // Only routes with config.rateLimit are limited (the AI endpoints).
  await app.register(rateLimit, { global: false });

  // Runs cut off by the last restart are marked failed (their state lived in the old process's memory).
  app.addHook('onReady', async () => {
    // Restarts the browser / stops runs before the container's memory limit kills the server.
    startMemoryGuard(app.supabase ?? undefined, app.log);
    if (!app.supabase) return;
    const n = await failInterruptedRuns(app.supabase);
    if (n) app.log.warn({ runs: n }, 'marked workflow runs interrupted by a restart as failed');
  });
  await app.register(apiRoutes, { prefix: '/api' });

  // Web app: hashed assets cached forever, everything else revalidated.
  await app.register(fastifyStatic, {
    root: config.webDist,
    wildcard: false,
    setHeaders(res, path) {
      res.header('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });

  // SPA fallback: unknown non-API GET routes serve index.html; unknown API routes return JSON 404.
  app.setNotFoundHandler((req, reply) => {
    if (req.method === 'GET' && !req.url.startsWith('/api')) return reply.sendFile('index.html');
    return reply.code(404).send({ error: 'Not Found' });
  });

  return app;
}
