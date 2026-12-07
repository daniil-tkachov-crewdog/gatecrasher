// /api/logs — Logs tab: pages of log lines (newest 100, then older pages) and the full details of one line.
// New and updated lines reach the browser through Supabase Realtime. Ported from Job Spammer core/logs/logStore.ts.
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { LOG_TYPES, logRowToEntry, type LogRow, type LogType } from '@gatecrasher/scripts/contracts';
import { runningTasks } from '../lib/logger.js';

const PAGE_SIZE = 100;
const COLUMNS = 'id, level, message, context, created_at';

export const logsRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', app.requireAuth);
  const db = () => app.supabase!;
  const uid = (req: FastifyRequest) => req.user!.id;

  /** Oldest first. `before` = a log id (older page); `type` = only that kind of line. */
  app.get<{ Querystring: { before?: string; type?: string } }>('/', async (req) => {
    let q = db().from('logs').select(COLUMNS).eq('user_id', uid(req)).order('id', { ascending: false }).limit(PAGE_SIZE + 1);
    const before = Number(req.query.before);
    if (Number.isFinite(before) && before > 0) q = q.lt('id', before);
    const type = req.query.type as LogType | undefined;
    if (type && LOG_TYPES.includes(type)) q = type === 'system' ? q.or('context->>type.eq.system,context->>type.is.null') : q.eq('context->>type', type);
    const { data, error } = await q;
    if (error) throw error;
    const rows = data as LogRow[];
    const entries = rows.slice(0, PAGE_SIZE).reverse().map(logRowToEntry);
    for (const e of entries) if (e.startedAt && !e.endedAt && !e.outcome && !runningTasks.has(e.id)) e.outcome = 'interrupted';
    return { entries, hasMore: rows.length > PAGE_SIZE };
  });

  /** Full details text of one line ('' if none). */
  app.get<{ Params: { id: string } }>('/:id/details', async (req) => {
    const { data, error } = await db().from('logs').select('context').eq('user_id', uid(req)).eq('id', Number(req.params.id) || 0).maybeSingle();
    if (error) throw error;
    return { details: ((data?.context as { details?: string } | null)?.details ?? '') };
  });
};
