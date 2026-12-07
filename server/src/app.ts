import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { config } from './config.js';
import { apiRoutes } from './routes/api.js';
import { authPlugin } from './plugins/auth.js';

export async function buildApp() {
  const app = Fastify({ logger: { level: config.logLevel }, trustProxy: true });

  await app.register(authPlugin);
  await app.register(apiRoutes, { prefix: '/api' });

  // Web app: hashed assets cached forever, everything else revalidated.
  await app.register(fastifyStatic, {
    root: config.webDist,
    wildcard: false,
    setHeaders(res, path) {
      res.setHeader('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });

  // SPA fallback: unknown non-API GET routes serve index.html; unknown API routes return JSON 404.
  app.setNotFoundHandler((req, reply) => {
    if (req.method === 'GET' && !req.url.startsWith('/api')) return reply.sendFile('index.html');
    return reply.code(404).send({ error: 'Not Found' });
  });

  return app;
}
