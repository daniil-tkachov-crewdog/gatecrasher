import type { FastifyPluginAsync } from 'fastify';
import { HttpError } from '../lib/store.js';
import { settingsRoutes } from './settings.js';
import { accountRoutes } from './account.js';
import { cvRoutes } from './cv.js';
import { databaseRoutes } from './database.js';
import { logsRoutes } from './logs.js';
import { workflowRoutes } from './workflow.js';
import { browserRoutes } from './browser.js';
import { adminRoutes } from './admin.js';

/** All backend endpoints live under /api. Pipeline routes (job search, CV, applications) go here. */
export const apiRoutes: FastifyPluginAsync = async (app) => {
  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) return reply.code(err.statusCode).send({ error: err.message });
    app.log.error(err);
    return reply.code(500).send({ error: 'Something went wrong' });
  });

  app.get('/health', async () => ({ status: 'ok' }));

  app.get('/me', { preHandler: app.requireAuth }, async (req) => req.user);

  await app.register(settingsRoutes, { prefix: '/settings' });
  await app.register(accountRoutes, { prefix: '/account' });
  await app.register(cvRoutes, { prefix: '/cv' });
  await app.register(databaseRoutes, { prefix: '/database' });
  await app.register(logsRoutes, { prefix: '/logs' });
  await app.register(workflowRoutes, { prefix: '/workflow' });
  await app.register(browserRoutes, { prefix: '/browser' });
  await app.register(adminRoutes, { prefix: '/admin' });
};
