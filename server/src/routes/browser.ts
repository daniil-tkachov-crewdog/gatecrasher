// /api/browser — the Browser tab: live view (Server-Sent Events: page state + JPEG frames), the user's mouse /
// keyboard input, address bar navigation and "Done" for the action-required banner. Ported from Job Spammer
// ui/features/browser/* + the browser IPC channels.
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { browserTab, type TabEvent, type TabInput } from '../lib/browser-tab.js';
import { HttpError } from '../lib/store.js';
import { logger } from '../lib/logger.js';

const HEARTBEAT_MS = 25_000;
const INPUT_TYPES = new Set(['mousedown', 'mouseup', 'mousemove', 'wheel', 'key', 'text']);

export const browserRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', app.requireAuth);
  const uid = (req: FastifyRequest) => req.user!.id;

  app.get('/state', async (req) => browserTab.state(uid(req)));

  app.get('/stream', (req, reply) => {
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    const send = (e: TabEvent) => res.write(`event: ${e.type}\ndata: ${e.type === 'frame' ? e.data : JSON.stringify(e.state)}\n\n`);
    const unwatch = browserTab.watch(uid(req), send);
    const beat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
    req.raw.on('close', () => {
      clearInterval(beat);
      unwatch();
    });
  });

  app.post('/input', async (req) => {
    const e = req.body as TabInput | null;
    if (!e || !INPUT_TYPES.has(e.type)) throw new HttpError(400, 'Unknown input');
    await browserTab.input(uid(req), e);
    return { ok: true };
  });

  app.post('/navigate', async (req) => {
    const url = String((req.body as { url?: unknown } | null)?.url ?? '').trim();
    try {
      await browserTab.navigate(uid(req), url);
    } catch (err) {
      throw new HttpError(400, err instanceof Error ? err.message : 'Cannot open this address');
    }
    return { ok: true };
  });

  for (const action of ['back', 'forward', 'reload', 'home'] as const)
    app.post(`/${action}`, async (req) => {
      await browserTab.history(uid(req), action);
      return { ok: true };
    });

  app.post('/done', async (req) => {
    if (browserTab.confirm(uid(req))) await logger(app.supabase!, uid(req)).add('system', 'User clicked Done in the Browser tab');
    return { ok: true };
  });

  app.post('/skip', async (req) => {
    if (browserTab.skip(uid(req))) await logger(app.supabase!, uid(req)).add('system', 'User clicked "Skip this application" in the Browser tab');
    return { ok: true };
  });
};
