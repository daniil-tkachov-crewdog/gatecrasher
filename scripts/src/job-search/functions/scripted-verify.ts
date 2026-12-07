// Scripted branch, step 4 "Verify them (AI)": one AI call per company with only the pages the filter kept
// (URL + page title + short snippet). The answer is forced JSON; only URLs that were sent are accepted.
// Ported from Job Spammer steps/scriptedVerify.ts.
import type { JsonFormat } from '../../shared/ai';
import { fillTemplate } from '../../shared/template';
import type { SourceCompany, WorkflowContext } from '../../pipeline/types';
import type { EntryValues } from './entry-data';
import type { FilterResult } from './scripted-filter';
import { aiLabel, errText, extractJson, stepAi } from './page-utils';

export interface VerifiedJob {
  url: string;
  title: string;
  location: string;
}

export interface VerifyResult {
  company: SourceCompany;
  jobs: VerifiedJob[];
}

const JOBS_FORMAT: JsonFormat = {
  name: 'jobs',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['jobs'],
    properties: {
      jobs: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['url', 'title', 'location'],
          properties: { url: { type: 'string' }, title: { type: 'string' }, location: { type: 'string' } },
        },
      },
    },
  },
};

export function parseJobs(output: string, sent: Set<string>): VerifiedJob[] {
  const data = extractJson(output) as { jobs?: unknown };
  if (!Array.isArray(data?.jobs)) throw new Error('AI answer has no "jobs" list');
  const seen = new Set<string>();
  return (data.jobs as Partial<VerifiedJob>[]).flatMap((j) => {
    const url = typeof j?.url === 'string' ? j.url.trim() : '';
    if (!sent.has(url) || seen.has(url)) return [];
    seen.add(url);
    return [{ url, title: String(j.title ?? '').trim(), location: String(j.location ?? '').trim() }];
  });
}

export async function verifyJobAdverts(ctx: WorkflowContext, filtered: FilterResult[], values: EntryValues): Promise<VerifyResult[]> {
  const template = ctx.settings.texts.verifyJobsPrompt;
  const opts = stepAi(ctx.settings.aiOptions.verifyJobsPrompt);
  const results: VerifyResult[] = [];

  for (const { company, candidates } of filtered) {
    if (!(await ctx.checkpoint())) break;
    if (!candidates.length) {
      await ctx.log.add('ai-match', `Nothing to verify: ${company.name}`, 'The filter kept no pages');
      continue;
    }
    const pages = candidates.map((c, i) => `[${i + 1}] URL: ${c.url}\nTitle: ${c.pageTitle || '(none)'}\nText: ${c.snippet}`).join('\n\n');
    const prompt = fillTemplate(template, { ...values, COMPANY_NAME: company.name, COMPANY_DOMAIN: company.domain, PAGES: pages });
    const task = await ctx.log.task('ai', `AI task: verify ${candidates.length} pages — ${company.name}`, prompt);
    try {
      const res = await ctx.ai(prompt, { format: JOBS_FORMAT, ...opts });
      await task.end('done');
      await ctx.log.add('ai', `AI output (${aiLabel(res)}): ${company.name}`, res.output);
      const jobs = parseJobs(res.output, new Set(candidates.map((c) => c.url)));
      results.push({ company, jobs });
      await ctx.log.add(
        'ai-match',
        `${jobs.length}/${candidates.length} job adverts verified: ${company.name}`,
        jobs.map((j) => `${j.title} — ${j.location}\n${j.url}`).join('\n\n') || 'None matched',
      );
    } catch (err) {
      if (ctx.signal.aborted) break;
      await task.end('failed');
      await ctx.log.add('error', `AI task failed: verify job adverts — ${company.name}`, errText(err));
    }
  }
  return results;
}
