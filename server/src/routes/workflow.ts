// /api/workflow — Dashboard: search criteria (auto-saved), Start / Pause / Resume / Stop / queue a job title,
// run status, the latest report and AI job title suggestions. Ported from Job Spammer core/workflow/* and
// core/ai/jobTitleSuggestions.ts.
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { resolveSection } from '@gatecrasher/scripts/settings';
import { suggestJobTitles } from '@gatecrasher/scripts/job-search';
import type { SearchCriteria } from '@gatecrasher/scripts/contracts';
import { HttpError, userStore } from '../lib/store.js';
import { logger } from '../lib/logger.js';
import { workflow } from '../lib/workflow.js';
import { toReport, type ReportRow } from '../lib/rows.js';

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Dashboard criteria from the browser, normalised. */
function criteriaOf(body: unknown): SearchCriteria {
  const d = resolveSection('dashboard', body) as Partial<SearchCriteria>;
  return {
    jobTitle: '',
    jobTitles: d.jobTitles ?? [],
    location: d.location ?? '',
    companies: d.companies ?? [],
    jobTypes: d.jobTypes ?? [],
    seniority: d.seniority ?? [],
    sector: d.sector ?? '',
    companyCount: d.companyCount ?? 10,
    searchProcess: d.searchProcess ?? 'ai',
    chooseJobs: d.chooseJobs === true,
  };
}

export const workflowRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', app.requireAuth);
  const db = () => app.supabase!;
  const uid = (req: FastifyRequest) => req.user!.id;

  app.get('/dashboard', async (req) => userStore(db(), uid(req)).get('dashboard'));
  app.put('/dashboard', async (req) => userStore(db(), uid(req)).put('dashboard', req.body));

  app.get('/status', async (req) => workflow.state(uid(req)));

  app.post('/start', async (req) => {
    const c = criteriaOf(req.body);
    if (!c.jobTitles.length || !c.location.trim() || c.companyCount < 1) throw new HttpError(400, 'Job title, location and number of companies are required');
    return workflow.start(db(), uid(req), c);
  });
  app.post('/enqueue', async (req) => workflow.enqueue(db(), uid(req), text((req.body as { jobTitle?: unknown } | null)?.jobTitle)));
  app.post('/pause', async (req) => workflow.pause(db(), uid(req)));
  app.post('/resume', async (req) => workflow.resume(db(), uid(req)));
  app.post('/stop', async (req) => workflow.stop(db(), uid(req)));
  /** The job adverts the user ticked on the Dashboard (when "Let me choose" is on). */
  app.post('/select', async (req) => {
    const raw = (req.body as { urls?: unknown } | null)?.urls;
    const urls = Array.isArray(raw) ? raw.filter((u): u is string => typeof u === 'string') : [];
    return workflow.select(db(), uid(req), urls);
  });

  /** The latest saved report, or null. */
  app.get('/last-report', async (req) => {
    const { data, error } = await db()
      .from('reports')
      .select('id, title, summary, storage_path, finished_at, created_at')
      .eq('user_id', uid(req))
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data ? toReport(data as ReportRow) : null;
  });

  /** "Suggest job titles": 3–5 other names of the same job. */
  app.post('/suggest-titles', async (req) => {
    const userId = uid(req);
    const raw = (req.body as { titles?: unknown } | null)?.titles;
    const titles = Array.isArray(raw) ? raw.filter((t): t is string => typeof t === 'string').slice(0, 20) : [];
    const store = userStore(db(), userId);
    const log = logger(db(), userId);
    const [connector, apiKey] = await Promise.all([store.get('ai_connector'), store.getSecret('ai_api_key')]);
    const task = await log.task('ai', `AI task: suggest job titles for ${titles.join(', ')}`);
    try {
      const res = await suggestJobTitles({ apiKey, model: connector.model, webSearch: connector.webSearch }, titles);
      await task.end('done', { details: res.prompt });
      if (res.output) await log.add('ai', `AI output (${res.model}): job title suggestions`, res.output);
      return { titles: res.titles };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await task.end('failed');
      await log.add('error', 'AI task failed: suggest job titles', msg);
      throw new HttpError(502, msg);
    }
  });
};
