// Admin-wide settings (public.admin_settings, service role only): workflow step settings and saved script edits.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_LINK_REMOVAL_WORDS, VERIFY_WORD_LISTS, defaultVerifySettings, type VerifyStepSettings, ENTRY_FIELD_OPTIONS, WEB_SEARCH_COMPANIES_PROMPT_TEMPLATE, type EntryDataSettings, type WebSearchStepSettings } from '@gatecrasher/scripts/contracts';

export type AdminStep = 'entry' | 'webSearch' | 'verify';
export const ADMIN_STEPS: readonly AdminStep[] = ['entry', 'webSearch', 'verify'];

/** Backend source files each step runs, shown in its Scripts tab (paths from the repo root). */
export const STEP_SCRIPTS: Record<AdminStep, string[]> = {
  entry: ['scripts/src/job-search/functions/entry-data.ts'],
  webSearch: [
    'scripts/src/job-search/functions/identify-job-sources.ts',
    'scripts/src/job-search/functions/site-crawl.ts',
    'scripts/src/job-search/functions/browser-page.ts',
    'scripts/src/job-search/functions/page-utils.ts',
    'scripts/src/shared/ai.ts',
  ],
  verify: ['scripts/src/job-search/functions/verify-job.ts', 'scripts/src/shared/contracts/verify.ts'],
};

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));

export const allEntryFieldsOn = (): EntryDataSettings =>
  Object.fromEntries(ENTRY_FIELD_OPTIONS.map((o) => [o.value, true])) as EntryDataSettings;

export const defaultWebSearchSettings = (): WebSearchStepSettings => ({ companiesPrompt: WEB_SEARCH_COMPANIES_PROMPT_TEMPLATE, model: '', webSearch: true, removalWords: [...DEFAULT_LINK_REMOVAL_WORDS] });

/** Default settings of each step. */
const DEFAULTS: Record<AdminStep, () => unknown> = { entry: allEntryFieldsOn, webSearch: defaultWebSearchSettings, verify: defaultVerifySettings };

function cleanSettings(step: AdminStep, value: unknown): unknown {
  if (step === 'entry') {
    const v = (value ?? {}) as Record<string, unknown>;
    return Object.fromEntries(ENTRY_FIELD_OPTIONS.map((o) => [o.value, v[o.value] !== false])) as EntryDataSettings;
  }
  if (step === 'webSearch') {
    const v = (value ?? {}) as Record<string, unknown>;
    const prompt = typeof v.companiesPrompt === 'string' && v.companiesPrompt.trim() ? v.companiesPrompt : WEB_SEARCH_COMPANIES_PROMPT_TEMPLATE;
    const words = Array.isArray(v.removalWords)
      ? [...new Set(v.removalWords.filter((w): w is string => typeof w === 'string').map((w) => w.trim().toLowerCase()).filter(Boolean))]
      : [...DEFAULT_LINK_REMOVAL_WORDS];
    const model = typeof v.model === 'string' ? v.model.trim() : '';
    return { companiesPrompt: prompt, model, webSearch: v.webSearch !== false, removalWords: words } satisfies WebSearchStepSettings;
  }
  if (step === 'verify') {
    const v = (value ?? {}) as Record<string, unknown>;
    const def = defaultVerifySettings();
    const clean = (x: unknown, d: string[]): string[] =>
      Array.isArray(x) ? [...new Set(x.filter((w): w is string => typeof w === 'string').map((w) => w.trim().toLowerCase()).filter(Boolean))] : d;
    return Object.fromEntries(VERIFY_WORD_LISTS.map(({ key }) => [key, clean(v[key], def[key])])) as unknown as VerifyStepSettings;
  }
  return value;
}

async function getKey(db: SupabaseClient, key: string): Promise<{ value: unknown; updatedAt: string } | null> {
  const { data, error } = await db.from('admin_settings').select('value, updated_at').eq('key', key).maybeSingle();
  if (error) throw error;
  return data ? { value: data.value, updatedAt: data.updated_at as string } : null;
}

async function putKey(db: SupabaseClient, key: string, value: unknown): Promise<string> {
  const updatedAt = new Date().toISOString();
  const { error } = await db.from('admin_settings').upsert({ key, value, updated_at: updatedAt });
  if (error) throw error;
  return updatedAt;
}

export async function getStepSettings(db: SupabaseClient, step: AdminStep): Promise<unknown> {
  const row = await getKey(db, `step:${step}:settings`);
  return cleanSettings(step, row?.value ?? DEFAULTS[step]());
}

export async function saveStepSettings(db: SupabaseClient, step: AdminStep, value: unknown): Promise<unknown> {
  const clean = cleanSettings(step, value);
  await putKey(db, `step:${step}:settings`, clean);
  return clean;
}

export interface StepScript {
  path: string;
  /** The code in the repository. */
  original: string;
  /** The admin's saved edit, or null. */
  saved: { code: string; savedAt: string } | null;
}

export async function getStepScripts(db: SupabaseClient, step: AdminStep): Promise<StepScript[]> {
  const row = await getKey(db, `step:${step}:script`);
  const edits = (row?.value ?? {}) as Record<string, { code: string; savedAt: string }>;
  return Promise.all(
    STEP_SCRIPTS[step].map(async (path) => ({
      path,
      original: await readFile(repoRoot + path, 'utf8').catch(() => ''),
      saved: edits[path] ?? null,
    })),
  );
}

export async function saveStepScript(db: SupabaseClient, step: AdminStep, path: string, code: string): Promise<StepScript[]> {
  const row = await getKey(db, `step:${step}:script`);
  const edits = (row?.value ?? {}) as Record<string, { code: string; savedAt: string }>;
  edits[path] = { code, savedAt: new Date().toISOString() };
  await putKey(db, `step:${step}:script`, edits);
  return getStepScripts(db, step);
}

/** Admin "Get the entry data" fields; all on when unset or when the table is not there yet. */
export async function adminEntryFields(db: SupabaseClient): Promise<EntryDataSettings> {
  try {
    return (await getStepSettings(db, 'entry')) as EntryDataSettings;
  } catch {
    return allEntryFieldsOn();
  }
}

/** Admin "Web search" settings; defaults when unset or when the table is not there yet. */
export async function adminWebSearch(db: SupabaseClient): Promise<WebSearchStepSettings> {
  try {
    return (await getStepSettings(db, 'webSearch')) as WebSearchStepSettings;
  } catch {
    return defaultWebSearchSettings();
  }
}

/** Admin "Job verification" keyword lists; defaults when unset or when the table is not there yet. */
export async function adminVerify(db: SupabaseClient): Promise<VerifyStepSettings> {
  try {
    return (await getStepSettings(db, 'verify')) as VerifyStepSettings;
  } catch {
    return defaultVerifySettings();
  }
}
