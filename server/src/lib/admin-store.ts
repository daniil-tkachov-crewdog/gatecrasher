// Admin-wide settings (public.admin_settings, service role only): Admin → Settings (AI) and every Admin → Workflow
// step's settings, plus saved script edits. Values are cleaned by resolveAdmin (scripts/src/settings).
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ADMIN_STEPS, resolveUi, type AdminSettings, type AdminStep, type UiConfig, type UiPageId, type UiSavedPage } from '@gatecrasher/scripts/contracts';
import { resolveAdmin } from '@gatecrasher/scripts/settings';

export { ADMIN_STEPS, type AdminStep };

/** Backend source files each step runs, shown in its Scripts tab (paths from the repo root). */
export const STEP_SCRIPTS: Record<AdminStep, string[]> = {
  ai: ['scripts/src/shared/ai.ts', 'server/src/lib/workflow.ts'],
  entry: ['scripts/src/job-search/functions/entry-data.ts'],
  webSearch: [
    'scripts/src/job-search/functions/identify-job-sources.ts',
    'scripts/src/job-search/functions/website-search.ts',
    'scripts/src/job-search/functions/board-search.ts',
    'scripts/src/job-search/functions/browser-page.ts',
    'scripts/src/job-search/functions/page-utils.ts',
    'scripts/src/shared/ai.ts',
  ],
  verify: ['scripts/src/job-search/functions/verify-job.ts', 'scripts/src/shared/contracts/verify.ts', 'scripts/src/pipeline/run-workflow.ts'],
  dbSearch: ['scripts/src/job-search/functions/database-search.ts', 'server/src/lib/source-sync.ts', 'scripts/src/job-search/functions/crawl-careers-page.ts'],
  dbFilter: ['scripts/src/job-search/functions/database-search.ts'],
  cv: [
    'scripts/src/cv/functions/generate-cv.ts',
    'scripts/src/cv/functions/load-candidate-profile.ts',
    'scripts/src/cv/functions/tailor-cv.ts',
    'scripts/src/cv/functions/validate-cv.ts',
    'scripts/src/cv/functions/render-cv-pdf.ts',
    'scripts/src/cv/functions/save-cv.ts',
    'scripts/src/cv/functions/purge-cvs.ts',
  ],
  account: ['scripts/src/application/functions/create-account.ts', 'scripts/src/application/functions/wait-for-verification-email.ts'],
  form: ['scripts/src/application/functions/apply-to-job.ts', 'scripts/src/application/functions/form-page.ts', 'scripts/src/pipeline/ask-for-help.ts'],
  apply: ['scripts/src/application/functions/apply-to-job.ts', 'scripts/src/application/functions/send-email-application.ts'],
  extension: [
    'scripts/src/extension/functions/plan-fill.ts',
    'scripts/src/extension/functions/match-key.ts',
    'scripts/src/extension/functions/pick-option.ts',
    'scripts/src/extension/functions/detect.ts',
    'scripts/src/extension/functions/ai-answer.ts',
    'server/src/routes/extension.ts',
  ],
};

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));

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

export async function getStepSettings<K extends AdminStep>(db: SupabaseClient, step: K): Promise<AdminSettings[K]> {
  const row = await getKey(db, `step:${step}:settings`);
  return resolveAdmin(step, row?.value);
}

export async function saveStepSettings<K extends AdminStep>(db: SupabaseClient, step: K, value: unknown): Promise<AdminSettings[K]> {
  const clean = resolveAdmin(step, value ?? {});
  await putKey(db, `step:${step}:settings`, clean);
  return clean;
}

/** Every admin setting at once (one query); defaults when unset or when the table is not there yet. */
export async function adminSettings(db: SupabaseClient): Promise<AdminSettings> {
  let rows: { key: string; value: unknown }[] = [];
  try {
    const { data, error } = await db.from('admin_settings').select('key, value').in('key', ADMIN_STEPS.map((s) => `step:${s}:settings`));
    if (error) throw error;
    rows = (data ?? []) as { key: string; value: unknown }[];
  } catch {
    rows = [];
  }
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  return Object.fromEntries(ADMIN_STEPS.map((s) => [s, resolveAdmin(s, byKey.get(`step:${s}:settings`))])) as unknown as AdminSettings;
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

// ── Admin → UI: page content and hidden pages (keys `ui:page:<id>`), cached in memory until the admin saves. ─────────

let uiCache: { at: number; config: UiConfig } | null = null;
const UI_CACHE_MS = 60_000;

async function savedUiPages(db: SupabaseClient): Promise<Record<string, UiSavedPage>> {
  const { data, error } = await db.from('admin_settings').select('key, value').like('key', 'ui:page:%');
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((r) => [(r.key as string).slice('ui:page:'.length), r.value as UiSavedPage]));
}

/** The website config (defaults when Supabase is missing or the read fails). */
export async function uiConfig(db: SupabaseClient | undefined): Promise<UiConfig> {
  if (uiCache && Date.now() - uiCache.at < UI_CACHE_MS) return uiCache.config;
  let saved: Record<string, UiSavedPage> = {};
  if (db) {
    try {
      saved = await savedUiPages(db);
    } catch {
      if (uiCache) return uiCache.config;
    }
  }
  const config = resolveUi(saved);
  uiCache = { at: Date.now(), config };
  return config;
}

/** Saves one page; content null = back to the defaults, missing = keep the saved content. */
export async function saveUiPage(db: SupabaseClient, id: UiPageId, page: { hidden?: unknown; content?: unknown }): Promise<UiConfig> {
  const value: UiSavedPage = { hidden: page.hidden === true };
  if (page.content && typeof page.content === 'object') value.content = page.content;
  else if (page.content === undefined) {
    // Only the hidden flag changed: keep the saved content.
    const row = await getKey(db, `ui:page:${id}`);
    const prev = (row?.value ?? {}) as UiSavedPage;
    if (prev.content !== undefined) value.content = prev.content;
  }
  await putKey(db, `ui:page:${id}`, value);
  uiCache = null;
  return uiConfig(db);
}
