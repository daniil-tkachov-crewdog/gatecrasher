// Step 2 "Identify job sources": fills the AI prompt from the entry data, asks the AI for companies and parses the
// JSON answer into { name, domain, careersUrl }. With companies in the Dashboard "Company name" field, the AI finds
// those companies' websites instead. Agencies mode: the AI picks staffing agencies' own websites; any job-listing /
// social / search site it still returns is dropped in code and logged. Ported from Job Spammer steps/jobSources.ts.
import type { JsonFormat } from '../../shared/ai';
import { fillTemplate } from '../../shared/template';
import { GIVEN_AGENCIES_PROMPT_TEMPLATE, GIVEN_COMPANIES_PROMPT_TEMPLATE, jobSourceWords } from '../../shared/contracts';
import type { SourceCompany, WorkflowContext } from '../../pipeline/types';
import { hasGivenCompanies, type EntryValues } from './entry-data';
import { aiLabel, errText, extractJson, stepAi } from './page-utils';

/** Forces the answer to be {"companies": [...]} JSON. */
const COMPANIES_FORMAT: JsonFormat = {
  name: 'companies',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['companies'],
    properties: {
      companies: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'domain', 'careersUrl'],
          properties: { name: { type: 'string' }, domain: { type: 'string' }, careersUrl: { type: 'string' } },
        },
      },
    },
  },
};

export function cleanDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[‐-―−]/g, '-')
    .replace(/^https?:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/^www\./, '');
}

/** Keeps careersUrl only if it is on the company's own domain (or a subdomain of it); otherwise ''. */
export function cleanCareersUrl(raw: string, domain: string): string {
  const url = raw.trim();
  if (!url) return '';
  let host: string;
  try {
    host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
  return host === domain || host.endsWith(`.${domain}`) ? url : '';
}

export function parseCompanies(output: string): SourceCompany[] {
  const data = extractJson(output);
  const list = Array.isArray(data) ? data : (data as { companies?: unknown })?.companies;
  if (!Array.isArray(list)) throw new Error('AI answer has no list of companies');
  const byDomain = new Map<string, SourceCompany>();
  for (const c of list as { name?: unknown; domain?: unknown; careersUrl?: unknown }[]) {
    if (typeof c?.name !== 'string' || typeof c?.domain !== 'string') continue;
    const name = c.name.trim();
    const domain = cleanDomain(c.domain);
    if (!name || !domain || /confidential/i.test(name) || domain.includes('confidential')) continue;
    const careersUrl = typeof c.careersUrl === 'string' ? cleanCareersUrl(c.careersUrl, domain) : '';
    const prev = byDomain.get(domain);
    if (prev) {
      if (!prev.careersUrl) prev.careersUrl = careersUrl;
      continue;
    }
    byDomain.set(domain, { name, domain, careersUrl });
  }
  return [...byDomain.values()];
}

/** Never a company's own website: job-listing sites, professional / social networks and search engines. */
const BANNED_HOST =
  /(^|\.)(linkedin|indeed|glassdoor|reed|totaljobs|cv-library|cvlibrary|monster|ziprecruiter|simplyhired|careerbuilder|adzuna|jooble|talent|jobsite|jobserve|caterer|cwjobs|guardianjobs|workcircle|careerjet|neuvoo|jobrapido|jobtome|whatjobs|lensa|dice|hired|wellfound|angel|otta|welcometothejungle|seek|jora|naukri|stepstone|xing|totaljobsgroup|google|bing|yahoo|duckduckgo|facebook|twitter|x|instagram|youtube|tiktok|reddit|gumtree|craigslist|upwork|fiverr|freelancer)\.[a-z.]+$/i;

/** Splits the AI answer into own websites and banned sites (with the reason). */
export function dropBanned(list: SourceCompany[]): { kept: SourceCompany[]; dropped: string[] } {
  const kept: SourceCompany[] = [];
  const dropped: string[] = [];
  for (const c of list) {
    if (BANNED_HOST.test(c.domain)) dropped.push(`${c.name} — ${c.domain}: job-listing, social or search site, not an own website`);
    else kept.push(c);
  }
  return { kept, dropped };
}

/** Web search branch: forces the answer to be {"companies": [{"name", "domain"}]} JSON, nothing else. */
const NAME_DOMAIN_FORMAT: JsonFormat = {
  name: 'companies',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['companies'],
    properties: {
      companies: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'domain'],
          properties: { name: { type: 'string' }, domain: { type: 'string' } },
        },
      },
    },
  },
};

/**
 * Returns the companies, or null if the step failed (the error is already logged).
 * `domainOnly` (Web search branch): the AI answer is forced to company name + domain only.
 */
export async function identifyJobSources(ctx: WorkflowContext, values: EntryValues, opts: { domainOnly?: boolean } = {}): Promise<SourceCompany[] | null> {
  const source = ctx.settings.source;
  const agencies = source === 'agencies';
  const w = jobSourceWords(source);
  const stepName = agencies ? 'Identify recruitment agencies' : 'Identify job sources';
  const given = hasGivenCompanies(values);
  const key = agencies ? 'agencySourcesPrompt' : 'jobSourcesPrompt';
  const template = given ? (agencies ? GIVEN_AGENCIES_PROMPT_TEMPLATE : GIVEN_COMPANIES_PROMPT_TEMPLATE) : ctx.settings.texts[key];
  const prompt = fillTemplate(template, values);
  const domainOnly = !!opts.domainOnly;

  const task = await ctx.log.task('ai', given ? `AI task: Find the websites of ${values.COMPANIES}` : `AI task: ${stepName}`, prompt);
  let output: string;
  try {
    const res = await ctx.ai(prompt, { format: domainOnly ? NAME_DOMAIN_FORMAT : COMPANIES_FORMAT, ...stepAi(ctx.settings.aiOptions[key]) });
    output = res.output;
    await task.end('done');
    await ctx.log.add('ai', `AI output (${aiLabel(res)})`, output);
  } catch (err) {
    if (ctx.signal.aborted) return null;
    await task.end('failed');
    await ctx.log.add('error', `AI task failed: ${stepName}`, errText(err));
    return null;
  }

  try {
    const { kept, dropped } = dropBanned(parseCompanies(output));
    if (dropped.length) await ctx.log.add('error', `Dropped ${dropped.length} banned sites from the AI answer`, dropped.join('\n'));
    if (!kept.length) throw new Error(`No ${w.many} with name + domain in the answer`);
    await ctx.log.add(
      'data',
      `${agencies ? 'Recruitment agencies' : 'Job sources'} identified: ${kept.length} ${w.many}`,
      kept.map((c) => (domainOnly ? `${c.name} — ${c.domain}` : `${c.name} — ${c.domain} — ${c.careersUrl || 'no careers page'}`)).join('\n'),
    );
    return kept;
  } catch (err) {
    await ctx.log.add('error', 'Could not read the AI answer', errText(err));
    return null;
  }
}
