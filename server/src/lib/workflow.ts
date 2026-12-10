// Dashboard workflow controller, one per user: start / pause / resume / stop and the queue of job titles. Each job
// title runs its own workflow (own logs, run row and report), one after another; titles added while it runs join
// the queue. Pause takes effect between steps; Stop also cancels a running AI request and the page load in progress.
// The browser is the user's Browser tab (lib/browser-tab.ts): watched live, kept between runs.
// Ported from Job Spammer core/workflow/workflowController.ts. State is in memory (a server restart ends runs).
import type { SupabaseClient } from '@supabase/supabase-js';
import { askAi, decryptSecret, encryptSecret } from '@gatecrasher/scripts/shared';
import type { DbEntry, LogType, ReportOutcome, SearchCriteria, TaskOutcome, WorkflowStatus } from '@gatecrasher/scripts/contracts';
import { createReport, describeCriteria, runWorkflow, type JobAdvert, type ReportBuilder, type StepLog, type WorkflowContext, type WorkflowSettingsData } from '@gatecrasher/scripts/pipeline';
import { browserTab } from './browser-tab.js';
import { loadApplicationSetup } from './account-context.js';
import { config } from '../config.js';
import { logger, type LogTask } from './logger.js';
import { userStore } from './store.js';
import { toDbEntry, type SourceRow } from './rows.js';
import { adminEntryFields, adminVerify, adminWebSearch } from './admin-store.js';

export interface WorkflowState {
  status: WorkflowStatus;
  /** Job title running now ('' when idle). */
  current: string;
  /** Job titles waiting to run. */
  queue: string[];
  /** Jobs found, waiting for the user to tick the ones to apply to ("Let me choose"). */
  pendingJobs: JobAdvert[];
}

interface UserRun {
  status: WorkflowStatus;
  current: string;
  queue: string[];
  base: SearchCriteria | null;
  abort: AbortController | null;
  resume: (() => void) | null;
  workflowTask: LogTask | null;
  /** Timed log entries still open (ended as failed / stopped with the run). */
  open: Set<StepLog>;
  report: ReportBuilder | null;
  runId: string | null;
  pending: JobAdvert[] | null;
  /** Ends the wait for the user's choice: ticked URLs, or null when stopped. */
  pick: ((urls: string[] | null) => void) | null;
}

const runs = new Map<string, UserRun>();

const runOf = (userId: string): UserRun => {
  let r = runs.get(userId);
  if (!r) runs.set(userId, (r = { status: 'idle', current: '', queue: [], base: null, abort: null, resume: null, workflowTask: null, open: new Set(), report: null, runId: null, pending: null, pick: null }));
  return r;
};

export const workflowState = (userId: string): WorkflowState => {
  const r = runs.get(userId);
  return r ? { status: r.status, current: r.current, queue: [...r.queue], pendingJobs: r.pending ?? [] } : { status: 'idle', current: '', queue: [], pendingJobs: [] };
};

function setStatus(r: UserRun, next: WorkflowStatus): void {
  r.status = next;
  if (next !== 'paused') {
    r.resume?.();
    r.resume = null;
  }
}

async function loadSettings(db: SupabaseClient, userId: string): Promise<WorkflowSettingsData> {
  const s = userStore(db, userId);
  const [jobSource, userEntryData, adminEntryData, webSearch, verify, candidateData, pdfCv, filter, userTexts, userAiOptions, cvProfile, application] = await Promise.all([
    s.get('job_source'),
    s.get('entry_data'),
    adminEntryFields(db),
    adminWebSearch(db),
    adminVerify(db),
    s.get('candidate_data'),
    s.get('pdf_cv'),
    s.get('filter'),
    s.get('text_settings'),
    s.get('ai_options'),
    s.get('cv_profile'),
    loadApplicationSetup(db, userId),
  ]);
  // A Dashboard field is used only when both the admin (Admin → Workflow) and the user have it ticked.
  const entryData = Object.fromEntries(Object.entries(userEntryData).map(([k, on]) => [k, on && adminEntryData[k as keyof typeof adminEntryData]])) as typeof userEntryData;
  // Admin → Workflow → Web search: its companies prompt, model (if chosen) and web search tick box are used in every run.
  const texts = { ...userTexts, jobSourcesPrompt: webSearch.companiesPrompt };
  const aiOptions = { ...userAiOptions, jobSourcesPrompt: { model: webSearch.model || userAiOptions.jobSourcesPrompt.model, webSearch: webSearch.webSearch } };
  return { source: jobSource.source, entryData, linkRemovalWords: webSearch.removalWords, verify, candidateData, pdfCv, filter, texts, aiOptions, cvProfile, application };
}

/** Saves the report: JSON file in the 'reports' bucket + a row in public.reports. Never throws. */
async function saveReport(db: SupabaseClient, userId: string, r: UserRun, report: ReportBuilder, outcome: ReportOutcome, log: ReturnType<typeof logger>): Promise<void> {
  try {
    const data = report.build(outcome);
    const d = new Date(data.finishedAt);
    const pad = (n: number) => String(n).padStart(2, '0');
    const title = `report-${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}_${pad(d.getUTCHours())}-${pad(d.getUTCMinutes())}-${pad(d.getUTCSeconds())}.json`;
    const storagePath = `${userId}/${title}`;
    const up = await db.storage.from('reports').upload(storagePath, JSON.stringify({ ...data, storagePath }, null, 2), { contentType: 'application/json', upsert: true });
    const saved = { ...data, storagePath: up.error ? '' : storagePath };
    const { error } = await db.from('reports').insert({
      user_id: userId,
      run_id: r.runId,
      title,
      summary: saved,
      storage_path: saved.storagePath || null,
      started_at: new Date(data.startedAt).toISOString(),
      finished_at: new Date(data.finishedAt).toISOString(),
    });
    if (error) throw new Error(error.message);
    await log.add('data', 'Workflow report saved', `Account → Storage → Reports: ${title}`);
  } catch (err) {
    await log.add('error', 'Could not save the workflow report', err instanceof Error ? err.message : String(err));
  }
}

async function finishRun(db: SupabaseClient, r: UserRun, outcome: ReportOutcome, summary: string | null): Promise<void> {
  if (!r.runId) return;
  const stats = r.report?.build(outcome).stats;
  await db
    .from('workflow_runs')
    .update({
      status: outcome,
      summary,
      finished_at: new Date().toISOString(),
      applications_submitted: stats?.submitted ?? 0,
      applications_unsuccessful: stats?.unsuccessful ?? 0,
    })
    .eq('id', r.runId)
    .then(() => undefined, () => undefined);
}

async function endOpen(r: UserRun, outcome: TaskOutcome): Promise<void> {
  const open = [...r.open];
  r.open.clear();
  await Promise.all(open.map((t) => t.end(outcome)));
}

/** Starts the workflow for the next queued job title, or goes idle when the queue is empty. */
async function startNext(db: SupabaseClient, userId: string): Promise<void> {
  const r = runOf(userId);
  const jobTitle = r.queue.shift();
  if (!jobTitle || !r.base) {
    r.queue = [];
    r.base = null;
    r.current = '';
    setStatus(r, 'idle');
    browserTab.release(userId);
    runs.delete(userId);
    return;
  }
  const criteria: SearchCriteria = { ...r.base, jobTitle };
  r.current = jobTitle;
  const { data: row } = await db.from('workflow_runs').insert({ user_id: userId, job_title: jobTitle, criteria }).select('id').single();
  r.runId = (row?.id as string | undefined) ?? null;
  const report = createReport(criteria);
  r.report = report;
  const base = logger(db, userId, r.runId ?? undefined);
  // Log wrapper: errors / "action required" go into the report; open timed entries are tracked for Stop.
  const log: WorkflowContext['log'] = {
    async add(type: LogType, message: string, details?: string) {
      if (type === 'error' || type === 'action-required') report.issue(type, message, details);
      await base.add(type, message, details);
    },
    async task(type: LogType, message: string, details?: string) {
      const t = await base.task(type, message, details);
      const step: StepLog = {
        end: async (outcome, update) => {
          r.open.delete(step);
          await t.end(outcome, update);
        },
      };
      r.open.add(step);
      return step;
    },
  };
  r.workflowTask = await base.task('system', `Workflow: "${jobTitle}" in ${criteria.location}`, r.queue.length ? `Queued next: ${r.queue.join(', ')}` : undefined);
  const abort = new AbortController();
  r.abort = abort;
  void run(db, userId, r, criteria, report, log, abort.signal);
}

async function run(db: SupabaseClient, userId: string, r: UserRun, criteria: SearchCriteria, report: ReportBuilder, log: WorkflowContext['log'], signal: AbortSignal): Promise<void> {
  const store = userStore(db, userId);
  const base = logger(db, userId, r.runId ?? undefined);
  let summary: string | null = null;
  try {
    const [settings, connector, apiKey] = await Promise.all([loadSettings(db, userId), store.get('ai_connector'), store.getSecret('ai_api_key')]);
    const creds = { apiKey, model: connector.model, webSearch: connector.webSearch };
    const ctx: WorkflowContext = {
      userId,
      db,
      signal,
      checkpoint: async () => {
        if (r.status === 'paused') await new Promise<void>((res) => (r.resume = res));
        return !signal.aborted;
      },
      log,
      ai: (prompt, opts = {}) => askAi(creds, prompt, { ...opts, signal }),
      settings,
      page: () => browserTab.page(userId),
      waitForUser: async (message, isDone, opts = {}) => {
        if (!opts.skippable) await log.add('action-required', message, 'Waiting for you in the Browser tab');
        const answer = await browserTab.waitForUser(userId, message, isDone, signal, opts);
        if (answer === 'done') await log.add('system', 'User action done — continuing');
        return answer;
      },
      stopWorkflow: async (reason) => {
        await log.add('system', `Stopping the workflow: ${reason}`);
        // Not awaited here: Stop waits for nothing from this run, and this run unwinds once its signal is aborted.
        void workflow.stop(db, userId);
      },
      secrets: {
        encrypt: (plain) => encryptSecret(plain, config.encryptionKey),
        decrypt: (cipher) => decryptSecret(cipher, config.encryptionKey),
      },
      databaseEntries: async (): Promise<DbEntry[]> => {
        const { data, error } = await db
          .from('company_sources')
          .select('id, type, name, domain, careers_url, jobs, frozen, last_synced_at, last_error, created_at')
          .eq('user_id', userId);
        if (error) throw new Error(error.message);
        return (data as SourceRow[]).map(toDbEntry);
      },
      chooseJobs: (jobs) =>
        new Promise<JobAdvert[] | null>((resolve) => {
          const onAbort = () => r.pick?.(null);
          r.pending = jobs;
          r.pick = (urls) => {
            r.pending = null;
            r.pick = null;
            signal.removeEventListener('abort', onAbort);
            resolve(urls ? jobs.filter((j) => urls.includes(j.url)) : null);
          };
          if (signal.aborted) onAbort();
          else signal.addEventListener('abort', onAbort, { once: true });
        }),
    };
    summary = await runWorkflow(ctx, criteria, report);
  } catch (err) {
    if (!signal.aborted) await log.add('error', 'Workflow error', err instanceof Error ? err.message : String(err));
  } finally {
    if (!signal.aborted) {
      const ok = summary !== null;
      await endOpen(r, 'failed');
      if (ok) await r.workflowTask?.end('done', summary ? { details: summary } : undefined);
      else await r.workflowTask?.end('failed');
      r.workflowTask = null;
      await saveReport(db, userId, r, report, ok ? 'completed' : 'failed', base);
      await finishRun(db, r, ok ? 'completed' : 'failed', summary);
      r.report = null;
      r.abort = null;
      r.runId = null;
      await startNext(db, userId);
    }
  }
}

export const workflow = {
  state: workflowState,

  async start(db: SupabaseClient, userId: string, criteria: SearchCriteria): Promise<WorkflowState> {
    const r = runOf(userId);
    if (r.status !== 'idle') return workflowState(userId);
    const titles = criteria.jobTitles.map((t) => t.trim()).filter(Boolean);
    if (!titles.length) return workflowState(userId);
    const c = { ...criteria, jobTitles: titles };
    setStatus(r, 'running');
    browserTab.retain(userId);
    const store = userStore(db, userId);
    await store.put('dashboard', c);
    const source = (await store.get('job_source')).source;
    await logger(db, userId).add('data', 'Dashboard data saved', describeCriteria(c, source));
    r.queue = [...titles];
    r.base = c;
    await startNext(db, userId);
    return workflowState(userId);
  },

  async enqueue(db: SupabaseClient, userId: string, jobTitle: string): Promise<WorkflowState> {
    const r = runs.get(userId);
    const t = jobTitle.trim();
    if (!r || r.status === 'idle' || !t || r.queue.some((q) => q.toLowerCase() === t.toLowerCase())) return workflowState(userId);
    r.queue.push(t);
    await logger(db, userId).add('system', `Job title queued: "${t}"`, `Queue: ${r.queue.join(', ')}`);
    return workflowState(userId);
  },

  async pause(db: SupabaseClient, userId: string): Promise<WorkflowState> {
    const r = runs.get(userId);
    if (r?.status !== 'running') return workflowState(userId);
    setStatus(r, 'paused');
    await logger(db, userId).add('system', 'Workflow paused', 'Takes effect after the current step');
    return workflowState(userId);
  },

  async resume(db: SupabaseClient, userId: string): Promise<WorkflowState> {
    const r = runs.get(userId);
    if (r?.status !== 'paused') return workflowState(userId);
    setStatus(r, 'running');
    await logger(db, userId).add('system', 'Workflow resumed');
    return workflowState(userId);
  },

  async select(db: SupabaseClient, userId: string, urls: string[]): Promise<WorkflowState> {
    const r = runs.get(userId);
    if (!r?.pick) return workflowState(userId);
    r.pick(urls);
    await logger(db, userId, r.runId ?? undefined).add('system', `Jobs chosen: ${urls.length}`);
    return workflowState(userId);
  },

  async stop(db: SupabaseClient, userId: string): Promise<WorkflowState> {
    const r = runs.get(userId);
    if (!r || r.status === 'idle') return workflowState(userId);
    r.abort?.abort();
    r.abort = null;
    void browserTab.interrupt(userId);
    r.queue = [];
    r.base = null;
    r.current = '';
    setStatus(r, 'idle');
    const log = logger(db, userId, r.runId ?? undefined);
    await endOpen(r, 'stopped');
    await r.workflowTask?.end('stopped');
    r.workflowTask = null;
    await log.add('system', 'Workflow stopped');
    if (r.report) await saveReport(db, userId, r, r.report, 'stopped', log);
    await finishRun(db, r, 'stopped', null);
    r.report = null;
    r.runId = null;
    browserTab.release(userId);
    runs.delete(userId);
    return workflowState(userId);
  },
};
