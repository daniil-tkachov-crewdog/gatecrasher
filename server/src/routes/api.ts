import type { FastifyPluginAsync } from 'fastify';

/** All backend endpoints live under /api. Pipeline routes (job search, CV, applications) go here. */
export const apiRoutes: FastifyPluginAsync = async (app) => {
  app.get('/health', async () => ({ status: 'ok' }));
};
