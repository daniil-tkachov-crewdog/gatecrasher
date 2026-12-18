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
import { extensionRoutes } from './extension.js';
import { billingRoutes } from './billing.js';
import { getStepSettings, uiConfig } from '../lib/admin-store.js';
import { uiBlockedBy } from '@gatecrasher/scripts/contracts';

/** All backend endpoints live under /api. Pipeline routes (job search, CV, applications) go here. */
export const apiRoutes: FastifyPluginAsync = async (app) => {
  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) return reply.code(err.statusCode).send({ error: err.message });
    app.log.error(err);
    return reply.code(500).send({ error: 'Something went wrong' });
  });

  app.get('/health', async () => ({ status: 'ok' }));

  // Admin → UI: the website's page content and hidden pages (public, no sign-in).
  // {limit} anywhere in the text = the Free plan's monthly applications (Admin → Extension).
  app.get('/ui', async (_req, reply) => {
    reply.header('Cache-Control', 'no-cache');
    const ui = await uiConfig(app.supabase ?? undefined);
    const limit = app.supabase ? (await getStepSettings(app.supabase, 'extension').catch(() => null))?.freeMonthlySubmits : undefined;
    return JSON.parse(JSON.stringify(ui).replaceAll('{limit}', String(limit ?? 25)));
  });

  // A page hidden in Admin → UI is unreachable: its API routes answer 404 whoever calls them.
  // Checked against the route the router matched (not the raw URL), so encoded or odd spellings
  // of a path (/api/%77orkflow, //workflow, /workflow/) can't slip past it.
  app.addHook('onRequest', async (req, reply) => {
    const route = req.routeOptions.url;
    if (!route) return; // no route matched → Fastify answers 404 anyway
    const path = route.replace(/^\/api/, '');
    if (path === '/ui' || path.startsWith('/admin')) return;
    const { hidden } = await uiConfig(app.supabase ?? undefined);
    if (hidden.length && uiBlockedBy(hidden, req.method, path)) return void reply.code(404).send({ error: 'This page is not available' });
  });

  app.get('/me', { preHandler: app.requireAuth }, async (req) => req.user);

  await app.register(settingsRoutes, { prefix: '/settings' });
  await app.register(accountRoutes, { prefix: '/account' });
  await app.register(cvRoutes, { prefix: '/cv' });
  await app.register(databaseRoutes, { prefix: '/database' });
  await app.register(logsRoutes, { prefix: '/logs' });
  await app.register(workflowRoutes, { prefix: '/workflow' });
  await app.register(browserRoutes, { prefix: '/browser' });
  await app.register(adminRoutes, { prefix: '/admin' });
  await app.register(extensionRoutes, { prefix: '/extension' });
  await app.register(billingRoutes, { prefix: '/billing' });
};
