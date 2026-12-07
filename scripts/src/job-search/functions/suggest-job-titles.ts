// Dashboard "Suggest job titles": asks the AI for 3–5 other names of the same job(s) as the titles already entered
// (e.g. "Web developer" → "Front-end developer"). Titles already entered are dropped. Ported from Job Spammer core/ai/jobTitleSuggestions.ts.
import { askAi, type AiCredentials, type JsonFormat } from '../../shared/ai';
import { extractJson } from './page-utils';

const FORMAT: JsonFormat = {
  name: 'titles',
  schema: { type: 'object', additionalProperties: false, required: ['titles'], properties: { titles: { type: 'array', items: { type: 'string' } } } },
};

export function jobTitlesPrompt(given: string[]): string {
  return (
    `Job titles a candidate is searching for: ${given.map((t) => `"${t}"`).join(', ')}.\n` +
    'Suggest 3 to 5 other job titles that employers use for the same kind of job (alternative names / variants of the same role, ' +
    'e.g. "Web developer" → "Front-end developer"). Do not repeat the given titles. Do not add seniority words. ' +
    'Answer as JSON: {"titles": ["..."]}.'
  );
}

/** New titles from the AI answer: no repeats of the given ones, at most 5. */
export function parseTitles(output: string, given: string[]): string[] {
  const data = extractJson(output) as { titles?: unknown };
  const have = new Set(given.map((t) => t.toLowerCase()));
  const out: string[] = [];
  for (const t of Array.isArray(data?.titles) ? data.titles : []) {
    const title = String(t).trim();
    if (title && !have.has(title.toLowerCase())) {
      have.add(title.toLowerCase());
      out.push(title);
    }
  }
  return out.slice(0, 5);
}

export async function suggestJobTitles(creds: AiCredentials, titles: string[]): Promise<{ titles: string[]; prompt: string; output: string; model: string }> {
  const given = titles.map((t) => t.trim()).filter(Boolean);
  if (!given.length) return { titles: [], prompt: '', output: '', model: '' };
  const prompt = jobTitlesPrompt(given);
  const res = await askAi(creds, prompt, { format: FORMAT, webSearch: false });
  return { titles: parseTitles(res.output, given), prompt, output: res.output, model: res.model };
}
