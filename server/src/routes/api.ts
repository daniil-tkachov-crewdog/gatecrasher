import type { FastifyPluginAsync } from 'fastify';
import { settingsRoutes } from './settings.js';

/** All backend endpoints live under /api. Pipeline routes (job search, CV, applications) go here. */
export const apiRoutes: FastifyPluginAsync = async (app) => {
  app.get('/health', async () => ({ status: 'ok' }));

  app.get('/me', { preHandler: app.requireAuth }, async (req) => req.user);

  await app.register(settingsRoutes, { prefix: '/settings' });
};
