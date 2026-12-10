// One workflow run for one Dashboard job title. Ported from Job Spammer core/workflow/workflowController.ts (run part;
// the start / pause / stop queue lives in the server). Step 1 "Get the entry data", then the Job Search stage
// branches by the Dashboard "Job Search Process":
// - AI-based (Web search): 2 "Identify job sources" (AI: name + domain), 3 "Scan the company websites" (script: crawl
//   every link, keyword filter), 5 "Save the job advert pages".
// - Scripted: 2 "Identify job sources (AI)", 3 "Filter out potential job adverts", 4 "Verify them (AI)", 5 "Save".
// - Database Search: the Database tab's stored links, filtered by script and checked live (no AI).
// Where to look = Recruitment agencies: step 2 is "Identify recruitment agencies"; the rest is the same.
// Job search uses only the company's own website. Then for each job advert: CV Generation stage, then the Application
// stage (4 Create an account — only behind a sign-up wall, 5 Fill the application form, 6 Apply).
import { JOB_SOURCE_OPTIONS, jobSourceWords, searchProcessLabel, type SearchCriteria } from '../shared/contracts';
import { describeValues } from '../shared/template';
import { generateCv } from '../cv/functions/generate-cv';
import { applyToJob } from '../application/functions/apply-to-job';
import { purgeExpiredCvs } from '../cv/functions/purge-cvs';
import { getEntryData, type EntryLists, type EntryValues } from '../job-search/functions/entry-data';
import { identifyJobSources } from '../job-search/functions/identify-job-sources';
import { crawlCompanySites } from '../job-search/functions/site-crawl';
import { verifyJobs } from '../job-search/functions/verify-job';
import { filterJobAdverts } from '../job-search/functions/scripted-filter';
import { verifyJobAdverts } from '../job-search/functions/scripted-verify';
import { runDatabaseSearch } from '../job-search/functions/database-search';
import { saveJobAdverts } from '../job-search/functions/save-job-adverts';
import { errText } from '../job-search/functions/page-utils';
import type { ReportBuilder } from './report';
import type { JobAdvert, SourceCompany, WorkflowContext } from './types';

const list = (items: string[]): string => (items.length ? items.join(', ') : '—');

/** Dashboard data, one field per line (for the logs). */
export function describeCriteria(c: SearchCriteria, source: WorkflowContext['settings']['source']): string {
  const w = jobSourceWords(source);
  return [
    `Where to look: ${JOB_SOURCE_OPTIONS.find((o) => o.value === source)?.label}`,
    `Job titles: ${list(c.jobTitles)}`,
    `Location: ${c.location}`,
    `${w.Many}: ${list(c.companies)}`,
    `Job type: ${list(c.jobTypes)}`,
    `Seniority: ${list(c.seniority)}`,
    `Business sector: ${c.sector?.trim() || '—'}`,
    `${w.Many} to find: ${c.companyCount}`,
    `Job Search Process: ${searchProcessLabel(c.searchProcess)}`,
  ].join('\n');
}

/** Step 2 of the AI-based and Scripted branches. */
async function identify(ctx: WorkflowContext, values: EntryValues, report: ReportBuilder, suffix: string, domainOnly = false): Promise<SourceCompany[] | null> {
  const stepName = ctx.settings.source === 'agencies' ? 'Identify recruitment agencies' : 'Identify job sources';
  if (!(await ctx.checkpoint())) return null;
  const step2 = await ctx.log.task('system', `Step 2: ${stepName}${suffix}`);
  const companies = await identifyJobSources(ctx, values, { domainOnly });
  if (ctx.signal.aborted) return null;
  if (!companies) {
    await step2.end('failed');
    await ctx.log.add('error', `Workflow ended: ${stepName} failed`);
    return null;
  }
  await step2.end();
  report.companies(companies);
  return companies;
}

/** Step 5 "Save the job advert pages". */
async function save(ctx: WorkflowContext, jobs: JobAdvert[]): Promise<void> {
  const step5 = await ctx.log.task('system', 'Step 5: Save the job advert pages');
  try {
    const added = await saveJobAdverts(ctx.db, ctx.userId, jobs);
    await step5.end('done', { details: `${jobs.length} saved (${added} new)` });
  } catch (err) {
    await step5.end('failed', { details: errText(err) });
  }
}

async function runAiSearch(ctx: WorkflowContext, values: EntryValues, lists: EntryLists, report: ReportBuilder): Promise<JobAdvert[] | null> {
  const w = jobSourceWords(ctx.settings.source);
  const companies = await identify(ctx, values, report, '', true);
  if (!companies) return null;

  if (!(await ctx.checkpoint())) return null;
  const step3 = await ctx.log.task('system', 'Step 3: Scan the company websites', `${companies.length} ${w.many} — every link on each website, keyword filter`);
  const results = await crawlCompanySites(ctx, companies, lists, ctx.settings.linkRemovalWords);
  if (ctx.signal.aborted) return null;
  await step3.end();
  const total = results.reduce((n, r) => n + r.jobs.length, 0);
  await ctx.log.add(
    'data',
    `Web search done: ${total} job pages from ${results.length}/${companies.length} ${w.many}`,
    results.map((r) => `${r.company.name} (${r.jobs.length}):\n${r.jobs.map((j) => j.url).join('\n')}`).join('\n\n') || 'No job pages found',
  );

  if (!(await ctx.checkpoint())) return null;
  const seen = new Set<string>();
  const found: JobAdvert[] = results.flatMap((r) => r.jobs.filter((j) => !seen.has(j.url) && seen.add(j.url)));

  // Job verification: live, with an apply form, Apply button or apply email.
  const step4 = await ctx.log.task('system', 'Step 4: Job verification', `${found.length} pages — live, a job advert, a way to apply`);
  const jobs = await verifyJobs(ctx, found, lists);
  if (!jobs) return null;
  await step4.end('done', { details: `${jobs.length} of ${found.length} job pages are live with a way to apply` });
  if (!(await ctx.checkpoint())) return null;
  await save(ctx, jobs);
  return jobs;
}

async function runScriptedSearch(ctx: WorkflowContext, values: EntryValues, report: ReportBuilder): Promise<JobAdvert[] | null> {
  const w = jobSourceWords(ctx.settings.source);
  const companies = await identify(ctx, values, report, ' (AI)');
  if (!companies) return null;

  if (!(await ctx.checkpoint())) return null;
  const step3 = await ctx.log.task('system', 'Step 3: Filter out potential job adverts', `${companies.length} ${w.many} — ${w.one} websites only`);
  const filtered = await filterJobAdverts(ctx, companies, values);
  if (ctx.signal.aborted) return null;
  const potential = filtered.reduce((n, r) => n + r.candidates.length, 0);
  await step3.end('done', { details: `${potential} potential job adverts from ${filtered.length}/${companies.length} ${w.many}` });

  if (!(await ctx.checkpoint())) return null;
  const step4 = await ctx.log.task('system', 'Step 4: Verify them (AI)', `${potential} pages`);
  const verified = await verifyJobAdverts(ctx, filtered, values);
  if (ctx.signal.aborted) return null;
  const total = verified.reduce((n, r) => n + r.jobs.length, 0);
  await step4.end('done', { details: `${total} of ${potential} pages verified as job adverts` });

  if (!(await ctx.checkpoint())) return null;
  await ctx.log.add(
    'data',
    `Scripted search done: ${total} job adverts from ${verified.filter((r) => r.jobs.length).length}/${companies.length} ${w.many}`,
    verified.filter((r) => r.jobs.length).map((r) => `${r.company.name} (${r.jobs.length}):\n${r.jobs.map((j) => `${j.title} — ${j.location}\n${j.url}`).join('\n')}`).join('\n\n') || 'No job adverts found',
  );
  const jobs: JobAdvert[] = verified.flatMap((r) => r.jobs.map((j) => ({ url: j.url, company: r.company.name, title: j.title, location: j.location })));
  await save(ctx, jobs);
  return jobs;
}

/** "Let me choose" on the Dashboard: waits for the user to tick the jobs to apply to. Null if stopped. */
async function chooseJobs(ctx: WorkflowContext, jobs: JobAdvert[], report: ReportBuilder): Promise<JobAdvert[] | null> {
  if (!ctx.chooseJobs || !(await ctx.checkpoint())) return ctx.signal.aborted ? null : jobs;
  const step = await ctx.log.task('system', 'Step: Choose the jobs to apply to', `${jobs.length} job adverts — waiting for your choice on the Dashboard`);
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
  const count = { noCv: 0, submitted: 0, unsuccessful: 0, help: 0 };
  for (const [i, job] of jobs.entries()) {
    if (!(await ctx.checkpoint())) return null;
    const isLast = i === jobs.length - 1;
    await ctx.log.add('system', `Job ${i + 1}/${jobs.length}: ${job.company}${job.title ? ` — ${job.title}` : ''}`, job.url);
    const cv = await generateCv(ctx, job, { isLast });
    if (ctx.signal.aborted) return null;
    if (!cv) {
      count.noCv++;
      report.result(job.url, 'unsuccessful', 'No CV: the customised CV could not be generated');
      await ctx.log.add('error', `Application skipped: no CV — ${job.company}`, job.url);
      continue;
    }
    const applied = await applyToJob(ctx, job, cv, { isLast });
    if (!applied || ctx.signal.aborted) return null;
    report.result(job.url, applied.status, applied.reason);
    if (applied.status === 'submitted') count.submitted++;
    else if (applied.status === 'unsuccessful') count.unsuccessful++;
    else count.help++;
  }
  return [
    `${jobs.length} job adverts: ${count.submitted} applications submitted`,
    count.unsuccessful ? `${count.unsuccessful} unsuccessful` : '',
    count.help ? `${count.help} need your action` : '',
    count.noCv ? `${count.noCv} without a CV` : '',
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
    const jobs =
      process === 'database' ? await runDatabaseSearch(ctx, lists) : process === 'scripted' ? await runScriptedSearch(ctx, values, report) : await runAiSearch(ctx, values, lists, report);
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
