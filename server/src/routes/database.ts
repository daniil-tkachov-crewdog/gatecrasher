// /api/database — Database tab: hand-picked company / agency websites and the links scraped from their career pages.
// Ported from Job Spammer core/database/sourceDb.ts. Scraping runs in the background (lib/source-sync.ts).
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import type { DbState } from '@gatecrasher/scripts/contracts';
import { duplicateIds, normalizeInput, splitDuplicates } from '@gatecrasher/scripts/database';
import { HttpError, userStore } from '../lib/store.js';
import { toDbEntry, type SourceRow } from '../lib/rows.js';
import { dequeue, enqueue, syncStatus } from '../lib/source-sync.js';

const COLUMNS = 'id, type, name, domain, careers_url, jobs, frozen, last_synced_at, last_error, created_at';
const MAX_ADD = 2000;

const ids = (body: unknown): string[] => {
  const raw = (body as { ids?: unknown } | null)?.ids;
  if (!Array.isArray(raw)) throw new HttpError(400, 'ids must be a list');
  return raw.filter((x): x is string => typeof x === 'string').slice(0, 5000);
};

export const databaseRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', app.requireAuth);
  const db = () => app.supabase!;
  const uid = (req: FastifyRequest) => req.user!.id;

  const rows = async (userId: string): Promise<SourceRow[]> => {
    const { data, error } = await db().from('company_sources').select(COLUMNS).eq('user_id', userId).order('created_at', { ascending: true });
    if (error) throw error;
    return data as SourceRow[];
  };

  const state = async (userId: string): Promise<DbState> => {
    let list = await rows(userId);
    // Old duplicates (same name, website and career page): keep the oldest.
    const dupes = duplicateIds(list.map((r) => ({ id: r.id, name: r.name, domain: r.domain, careersUrl: r.careers_url, addedAt: new Date(r.created_at).getTime() })));
    if (dupes.length) {
      await db().from('company_sources').delete().eq('user_id', userId).in('id', dupes);
      list = list.filter((r) => !dupes.includes(r.id));
    }
    return { entries: list.map(toDbEntry).reverse(), ...syncStatus(userId) };
  };

  app.get('/', async (req) => state(uid(req)));

  /** Adds entries (duplicates skipped) and scrapes them in the background. */
  app.post('/', async (req) => {
    const userId = uid(req);
    const raw = (req.body as { entries?: unknown } | null)?.entries;
    if (!Array.isArray(raw)) throw new HttpError(400, 'entries must be a list');
    const inputs = raw.slice(0, MAX_ADD).map(normalizeInput);
    const valid = inputs.filter((i) => i !== null);
    const existing = (await rows(userId)).map((r) => ({ name: r.name, domain: r.domain, careersUrl: r.careers_url }));
    const { fresh, skipped } = splitDuplicates(existing, valid);
    const log = userStore(db(), userId).log;
    if (skipped.length) await log(`Database: ${skipped.length} duplicate ${skipped.length === 1 ? 'entry' : 'entries'} skipped`, skipped.map((s) => `${s.name} — ${s.careersUrl}`).join('\n'), 'warn');
    if (inputs.length > valid.length) await log(`Database: ${inputs.length - valid.length} invalid ${inputs.length - valid.length === 1 ? 'row' : 'rows'} skipped`, '', 'warn');
    if (fresh.length) {
      const { data, error } = await db()
        .from('company_sources')
        .insert(fresh.map((f) => ({ user_id: userId, type: f.type, name: f.name, domain: f.domain, careers_url: f.careersUrl })))
        .select(COLUMNS);
      if (error) throw error;
      const added = data as SourceRow[];
      await log(`Database: ${added.length} ${added.length === 1 ? 'entry' : 'entries'} added`, added.map((a) => a.name).join(', '));
      enqueue(db(), userId, added.map((a) => ({ id: a.id, name: a.name, careersUrl: a.careers_url, domain: a.domain })));
    }
    return state(userId);
  });

  app.post('/remove', async (req) => {
    const userId = uid(req);
    const list = ids(req.body);
    if (list.length) {
      dequeue(userId, list);
      const { error } = await db().from('company_sources').delete().eq('user_id', userId).in('id', list);
      if (error) throw error;
      await userStore(db(), userId).log(`Database: ${list.length} ${list.length === 1 ? 'entry' : 'entries'} deleted`);
    }
    return state(userId);
  });

  app.put('/frozen', async (req) => {
    const userId = uid(req);
    const list = ids(req.body);
    const frozen = (req.body as { frozen?: unknown }).frozen === true;
    if (list.length) {
      const { error } = await db().from('company_sources').update({ frozen }).eq('user_id', userId).in('id', list);
      if (error) throw error;
      await userStore(db(), userId).log(`Database: ${list.length} ${list.length === 1 ? 'entry' : 'entries'} ${frozen ? 'frozen' : 'unfrozen'}`);
    }
    return state(userId);
  });

  /** Re-scrapes every entry that is not frozen. */
  app.post('/sync', async (req) => {
    const userId = uid(req);
    const list = (await rows(userId)).filter((r) => !r.frozen);
    await userStore(db(), userId).log(`Database: sync started`, `${list.length} ${list.length === 1 ? 'entry' : 'entries'}`);
    enqueue(db(), userId, list.map((r) => ({ id: r.id, name: r.name, careersUrl: r.careers_url, domain: r.domain })));
    return state(userId);
  });
};
