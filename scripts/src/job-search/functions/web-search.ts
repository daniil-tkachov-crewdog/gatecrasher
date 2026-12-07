// AI-based branch, step 3 "Run web search query": for each company, opens its careers page in the run's browser tab,
// collects every link (following "Next" / "Load more"), then asks the AI which links are single job adverts matching
// the search. Ported from Job Spammer steps/webSearch.ts.
import { fillTemplate } from '../../shared/template';
import type { SourceCompany, WorkflowContext } from '../../pipeline/types';
import { collectLinks, type PageLink } from './browser-page';
import type { EntryValues } from './entry-data';
import { aiLabel, errText, extractJson } from './page-utils';

export interface SearchResult {
  company: SourceCompany;
  /** Job advert URLs the AI picked. */
  links: string[];
}

/** Safety cap on links sent to the AI in one prompt. */
const MAX_LINKS_FOR_AI = 2_000;

export function parseUrls(output: string): string[] {
  const data = extractJson(output);
  if (!Array.isArray(data)) throw new Error('AI answer is not a JSON list');
  return [...new Set(data.filter((u): u is string => typeof u === 'string' && /^https?:\/\//.test(u.trim())).map((u) => u.trim()))];
}

export function careersUrlOf(c: SourceCompany): string {
  if (/^https?:\/\//i.test(c.careersUrl)) return c.careersUrl;
  return c.careersUrl ? `https://${c.careersUrl.replace(/^\/+/, '')}` : '';
}

/** Returns the results so far. Stops early if the run is stopped. */
export async function runWebSearch(ctx: WorkflowContext, companies: SourceCompany[], values: EntryValues): Promise<SearchResult[]> {
  const template = ctx.settings.texts.jobLinksPrompt;
  const results: SearchResult[] = [];

  for (const [i, company] of companies.entries()) {
    if (!(await ctx.checkpoint())) break;
    const label = `${i + 1}/${companies.length}: ${company.name}`;
    const startUrl = careersUrlOf(company);
    if (!startUrl) {
      await ctx.log.add('error', `No careers page: ${company.name}`, 'The AI gave no careers URL for this company — skipped');
      continue;
    }

    const browse = await ctx.log.task('search', `Careers page ${label}`, startUrl);
    let links: PageLink[];
    try {
      const res = await collectLinks(await ctx.page(), startUrl, ctx.signal);
      if (ctx.signal.aborted) break;
      links = res.links;
      await browse.end('done', { details: `${startUrl}\n${res.pages} page${res.pages === 1 ? '' : 's'} read` });
    } catch (err) {
      if (ctx.signal.aborted) break;
      await browse.end('failed');
      await ctx.log.add('error', `Could not read careers page: ${company.name}`, errText(err));
      continue;
    }

    const lines = links.slice(0, MAX_LINKS_FOR_AI).map((l) => `${l.text || '(no text)'} → ${l.url}`);
    await ctx.log.add(
      'data',
      `${links.length} links collected: ${company.name}`,
      (links.length > MAX_LINKS_FOR_AI ? `Only the first ${MAX_LINKS_FOR_AI} are sent to the AI\n` : '') + (lines.join('\n') || 'No links'),
    );
    if (!links.length) continue;
    if (!(await ctx.checkpoint())) break;

    const prompt = fillTemplate(template, { ...values, COMPANY_NAME: company.name, COMPANY_DOMAIN: company.domain, LINKS: lines.join('\n') });
    const ai = await ctx.log.task('ai', `AI task: pick job adverts — ${company.name}`, prompt);
    try {
      const res = await ctx.ai(prompt);
      await ai.end('done');
      await ctx.log.add('ai', `AI output (${aiLabel(res)}): ${company.name}`, res.output);
      const picked = parseUrls(res.output);
      results.push({ company, links: picked });
      await ctx.log.add('data', `${picked.length} job adverts selected: ${company.name}`, picked.join('\n') || 'None matched');
    } catch (err) {
      if (ctx.signal.aborted) break;
      await ai.end('failed');
      await ctx.log.add('error', `AI task failed: pick job adverts — ${company.name}`, errText(err));
    }
  }
  return results;
}
