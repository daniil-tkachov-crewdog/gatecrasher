// One workflow run for one Dashboard job title. Ported from Job Spammer core/workflow/workflowController.ts (run part;
// the start / pause / stop queue lives in the server). Steps follow Admin → Workflow:
// 1 "Get the entry data", then the Job Search stage by the Dashboard "Job Search Process":
// - Web search: 2.1.1 "Web search" — Where to look = Companies / Recruitment agencies: AI finds them (name + domain),
//   then the browser opens their websites and the AI picks the links to their job adverts; Where to look = Job boards: the admin's job boards are searched. 2.1.2 "Job
//   verification", then the found adverts are saved.
// - Database search: 2.2.1 "Database search" (stored links), 2.2.2 "Filter out unsuitable jobs", 2.2.3 "Job verification".
// Both branches end with "Choose the jobs to apply to" when the Dashboard says "Let me choose". Then for each job
// advert: 3 CV generation, then the Application stage (4 Create an account — only behind a sign-up wall, 5 Fill the
// application form, 6 Apply).
import { JOB_SOURCE_OPTIONS, jobSourceWords, searchProcessLabel, type SearchCriteria } from '../shared/contracts';
import { describeValues } from '../shared/template';
import { generateCv } from '../cv/functions/generate-cv';
import { applyToJob } from '../application/functions/apply-to-job';
import { appliedKey, appliedUrls, recordApplied, sameJobKey } from '../application/functions/applied-store';
import { purgeExpiredCvs } from '../cv/functions/purge-cvs';
import { getEntryData, type EntryLists, type EntryValues } from '../job-search/functions/entry-data';
import { identifyJobSources } from '../job-search/functions/identify-job-sources';
import { searchCompanySites } from '../job-search/functions/website-search';
import { searchJobBoards } from '../job-search/functions/board-search';
import { verifyJobs } from '../job-search/functions/verify-job';
import { runDatabaseSearch } from '../job-search/functions/database-search';
import { saveJobAdverts } from '../job-search/functions/save-job-adverts';
import { errText } from '../job-search/functions/page-utils';
import type { ReportBuilder } from './report';
import type { JobAdvert, WorkflowContext } from './types';

const list = (items: string[]): string => (items.length ? items.join(', ') : '—');

/** Dashboard data, one field per line (for the logs). */
export function describeCriteria(c: SearchCriteria, source: WorkflowContext['settings']['source']): string {
  const w = jobSourceWords(source);
  return [
    `Where to look: ${JOB_SOURCE_OPTIONS.find((o) => o.value === source)?.label}`,
    `Job titles: ${list(c.jobTitles)}`,
    `Location: ${c.location}`,
    source === 'boards' ? '' : `${w.Many}: ${list(c.companies)}`,
    `Job type: ${list(c.jobTypes)}`,
    `Seniority: ${list(c.seniority)}`,
    `Business sector: ${c.sector?.trim() || '—'}`,
    source === 'boards' ? '' : `${w.Many} to find: ${c.companyCount}`,
    `Job Search Process: ${searchProcessLabel(c.searchProcess)}`,
    `Which jobs to apply to: ${c.chooseJobs ? 'Let me choose' : 'All found'}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Saves the found job advert pages (Account → Storage). */
async function save(ctx: WorkflowContext, jobs: JobAdvert[]): Promise<void> {
  const step5 = await ctx.log.task('system', 'Save the job advert pages');
  try {
    const added = await saveJobAdverts(ctx.db, ctx.userId, jobs);
    await step5.end('done', { details: `${jobs.length} saved (${added} new)` });
  } catch (err) {
    await step5.end('failed', { details: errText(err) });
  }
}

/** 2.1.1 with Where to look = Companies / Recruitment agencies: AI finds them, then browses their websites to the job adverts. */
async function findOnWebsites(ctx: WorkflowContext, values: EntryValues, lists: EntryLists, report: ReportBuilder): Promise<JobAdvert[] | null> {
  const w = jobSourceWords(ctx.settings.source);
  const stepName = ctx.settings.source === 'agencies' ? 'Identify recruitment agencies' : 'Identify job sources';
  const step = await ctx.log.task('system', `Step 2.1.1: Web search — ${stepName}`);
  const companies = await identifyJobSources(ctx, values);
  if (ctx.signal.aborted) return null;
  if (!companies) {
    await step.end('failed');
    await ctx.log.add('error', `Workflow ended: ${stepName} failed`);
    return null;
  }
  await step.end('done', { details: `${companies.length} ${w.many}` });
  report.companies(companies);

  if (!(await ctx.checkpoint())) return null;
  const scan = await ctx.log.task('system', 'Step 2.1.1: Web search — search the websites', `${companies.length} ${w.many} — the AI picks the links from the home page to the job adverts`);
  const results = await searchCompanySites(ctx, companies, values, (c, reason) => report.companyError(c.name, reason));
  if (ctx.signal.aborted) return null;
  await scan.end();
  const total = results.reduce((n, r) => n + r.jobs.length, 0);
  await ctx.log.add(
    'data',
    `Web search done: ${total} job pages from ${results.length}/${companies.length} ${w.many}`,
    results.map((r) => `${r.company.name} (${r.jobs.length}):\n${r.jobs.map((j) => j.url).join('\n')}`).join('\n\n') || 'No job pages found',
  );
  const seen = new Set<string>();
  return results.flatMap((r) => r.jobs.filter((j) => !seen.has(j.url) && seen.add(j.url)));
}

/** 2.1.1 with Where to look = Job boards: searches every enabled admin job board. (No company rows in the report.) */
async function findOnBoards(ctx: WorkflowContext, values: EntryValues, lists: EntryLists): Promise<JobAdvert[] | null> {
  const step = await ctx.log.task('system', 'Step 2.1.1: Web search — search the job boards');
  const found = await searchJobBoards(ctx, values, lists);
  if (!found) return null;
  await step.end('done', { details: found.boards.map((b) => `${b.board.name}: ${b.found}`).join('\n') || 'No boards' });
  await ctx.log.add('data', `Job board search done: ${found.jobs.length} job adverts`, found.jobs.map((j) => `${j.company} — ${j.title}\n${j.url}`).join('\n') || 'No job adverts found');
  return found.jobs;
}

/** Web search branch: 2.1.1 Web search, 2.1.2 Job verification, then save. */
async function runWebSearch(ctx: WorkflowContext, values: EntryValues, lists: EntryLists, report: ReportBuilder): Promise<JobAdvert[] | null> {
  if (!(await ctx.checkpoint())) return null;
  const found = ctx.settings.source === 'boards' ? await findOnBoards(ctx, values, lists) : await findOnWebsites(ctx, values, lists, report);
  if (!found || !(await ctx.checkpoint())) return null;

  // 2.1.2 Job verification: live, a job advert, with an apply form, Apply button or apply email.
  const step = await ctx.log.task('system', 'Step 2.1.2: Job verification', `${found.length} pages — live, a job advert, a way to apply`);
  const jobs = await verifyJobs(ctx, found, lists);
  if (!jobs) return null;
  await step.end('done', { details: `${jobs.length} of ${found.length} job pages are live with a way to apply` });
  if (!(await ctx.checkpoint())) return null;
  await save(ctx, jobs);
  return jobs;
}

/**
 * "Choose the jobs to apply to" — the end of Job verification in both branches when the Dashboard says "Let me
 * choose": waits for the user to tick the jobs to apply to. Null if stopped.
 */
async function chooseJobs(ctx: WorkflowContext, jobs: JobAdvert[], report: ReportBuilder): Promise<JobAdvert[] | null> {
  if (!ctx.chooseJobs || !(await ctx.checkpoint())) return ctx.signal.aborted ? null : jobs;
  const step = await ctx.log.task('system', 'Job verification: choose the jobs to apply to', `${jobs.length} job adverts — waiting for your choice on the Dashboard`);
  const picked = await ctx.chooseJobs(jobs);
  if (!picked || ctx.signal.aborted) return null;
  await step.end('done', { details: `${picked.length} of ${jobs.length} chosen` });
  const keep = new Set(picked.map((j) => j.url));
  for (const j of jobs) if (!keep.has(j.url)) report.result(j.url, 'not-processed', 'Not chosen on the Dashboard');
  return picked;
}

/** CV Generation + Application stages, one job advert at a time. Returns a summary, or null if stopped. */
async function runJobs(ctx: WorkflowContext, jobs: JobAdvert[], report: ReportBuilder): Promise<string | null> {
  await purgeExpiredCvs(ctx.db, ctx.userId).catch(() => undefined);
  const count = { noCv: 0, submitted: 0, unsuccessful: 0, help: 0, skipped: 0 };
  // Adverts already applied to in an earlier run are skipped (the user's own log of successful applications).
  let applied = new Set<string>();
  try {
    applied = await appliedUrls(ctx.db, ctx.userId, jobs.map((j) => j.url));
  } catch (err) {
    await ctx.log.add('error', 'Could not read the earlier successful applications: no advert is skipped', errText(err));
  }
  /** Same company + job title seen in this run (the same job posted twice, e.g. hybrid and remote). */
  const seenJobs = new Map<string, string>();
  for (const [i, job] of jobs.entries()) {
    if (!(await ctx.checkpoint())) return null;
    const isLast = i === jobs.length - 1;
    await ctx.log.add('system', `Job ${i + 1}/${jobs.length}: ${job.company}${job.title ? ` — ${job.title}` : ''}`, job.url);
    if (applied.has(appliedKey(job.url))) {
      count.skipped++;
      report.result(job.url, 'not-processed', 'Already applied in an earlier run');
      await ctx.log.add('data', `Skipped: already applied in an earlier run — ${job.company}`, job.url);
      continue;
    }
    const twin = job.title ? seenJobs.get(sameJobKey(job)) : undefined;
    if (twin) {
      count.skipped++;
      report.result(job.url, 'not-processed', `Same job as ${twin} (same company and job title)`);
      await ctx.log.add('data', `Skipped: same job posted twice — ${job.company}${job.title ? ` — ${job.title}` : ''}`, `${job.url}\nSame as: ${twin}`);
      continue;
    }
    if (job.title) seenJobs.set(sameJobKey(job), job.url);
    const cv = await generateCv(ctx, job, { isLast });
    if (ctx.signal.aborted) return null;
    if (!cv) {
      count.noCv++;
      report.result(job.url, 'unsuccessful', 'No CV: the customised CV could not be generated');
      await ctx.log.add('error', `Application skipped: no CV — ${job.company}`, job.url);
      continue;
    }
    const result = await applyToJob(ctx, job, cv, { isLast });
    if (!result || ctx.signal.aborted) return null;
    report.result(job.url, result.status, result.reason);
    if (result.status === 'submitted') {
      count.submitted++;
      try {
        await recordApplied(ctx.db, ctx.userId, job, result.reason);
      } catch (err) {
        await ctx.log.add('error', `Could not save the successful application — ${job.company}`, `${job.url}\n${errText(err)}`);
      }
    }
    else if (result.status === 'unsuccessful') count.unsuccessful++;
    else count.help++;
  }
  return [
    `${jobs.length} job adverts: ${count.submitted} applications submitted`,
    count.unsuccessful ? `${count.unsuccessful} unsuccessful` : '',
    count.help ? `${count.help} need your action` : '',
    count.noCv ? `${count.noCv} without a CV` : '',
    count.skipped ? `${count.skipped} skipped (already applied or the same job twice)` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

/**
 * Runs the workflow for `criteria.jobTitle`. Returns the summary if it completed, null if it failed or was stopped.
 * Errors are logged, never thrown.
 */
export async function runWorkflow(ctx: WorkflowContext, criteria: SearchCriteria, report: ReportBuilder): Promise<string | null> {
  try {
    if (!(await ctx.checkpoint())) return null;
    const step1 = await ctx.log.task('system', 'Step 1: Get the entry data');
    const { values, lists } = getEntryData(criteria, ctx.settings.entryData);
    await step1.end();
    await ctx.log.add('data', 'Entry data ready', describeValues(values));

    const process = criteria.searchProcess ?? 'ai';
    const sourceLabel = JOB_SOURCE_OPTIONS.find((o) => o.value === ctx.settings.source)?.label;
    await ctx.log.add('system', `Job Search Process: ${searchProcessLabel(process)} · Where to look: ${sourceLabel}`);
    const jobs = process === 'database' ? await runDatabaseSearch(ctx, lists) : await runWebSearch(ctx, values, lists, report);
    if (!jobs) return null;
    report.jobs(jobs);
    if (process === 'database' && jobs.length) {
      await save(ctx, jobs);
    }
    if (!jobs.length) return 'No job adverts found';
    const chosen = criteria.chooseJobs ? await chooseJobs(ctx, jobs, report) : jobs;
    if (!chosen) return null;
    return chosen.length ? await runJobs(ctx, chosen, report) : 'No job adverts chosen';
  } catch (err) {
    if (!ctx.signal.aborted) await ctx.log.add('error', 'Workflow error', errText(err));
    return null;
  }
}
