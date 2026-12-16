// Cleans an admin step setting (Admin → Workflow, Admin → Settings): unknown keys are dropped, wrong types, empty
// prompts and out-of-range numbers fall back to the default. Used when loading and to validate what the admin sends.
import {
  ADMIN_STEPS,
  JOB_TYPE_OPTIONS,
  SENIORITY_OPTIONS,
  VERIFY_WORD_LISTS,
  type AdminSettings,
  type AdminStep,
  type AiPromptSettings,
  type JobBoard,
  type VerifyStepSettings,
  type VerifyWordLists,
} from '../../shared/contracts';
import { ADMIN_DEFAULTS, CODE_WAIT_MAX, CODE_WAIT_MIN, MAX_PAGES_MAX, MAX_PAGES_MIN } from '../defaults';
import { bool, flags, int, obj, str, text, words } from './values';

const model = (v: unknown): string => str(v, '').trim().slice(0, 100);

function aiPrompt(v: unknown, d: AiPromptSettings): AiPromptSettings {
  const s = obj(v);
  return { prompt: text(s.prompt, d.prompt), model: model(s.model), webSearch: typeof s.webSearch === 'boolean' ? s.webSearch : null };
}

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

/** A board search URL must be http(s) and must use {JOB_TITLE} (otherwise every run would read the same page). */
export function validBoardUrl(url: string): boolean {
  try {
    const u = new URL(url.replace(/\{[A-Z_]+\}/g, 'x'));
    return /^https?:$/.test(u.protocol) && url.includes('{JOB_TITLE}');
  } catch {
    return false;
  }
}

/** Job boards: bad rows (no name or an invalid search URL) are dropped; ids are kept unique. */
export function cleanBoards(v: unknown, d: JobBoard[]): JobBoard[] {
  if (!Array.isArray(v)) return d.map((b) => ({ ...b }));
  const ids = new Set<string>();
  const out: JobBoard[] = [];
  for (const raw of v.slice(0, 50)) {
    const b = obj(raw);
    const name = str(b.name, '').trim().slice(0, 100);
    const searchUrl = str(b.searchUrl, '').trim().slice(0, 1000);
    if (!name || !validBoardUrl(searchUrl)) continue;
    let id = slug(str(b.id, '')) || slug(name) || 'board';
    for (let n = 2; ids.has(id); n++) id = `${slug(name) || 'board'}-${n}`;
    ids.add(id);
    out.push({
      id,
      name,
      searchUrl,
      enabled: bool(b.enabled, true),
      applyOnBoard: bool(b.applyOnBoard, true),
      needsLogin: bool(b.needsLogin, false),
      maxPages: int(b.maxPages, 5, 1, 25),
    });
  }
  return out;
}

const CLEANERS: { [K in AdminStep]: (v: unknown, d: AdminSettings[K]) => AdminSettings[K] } = {
  ai: (v, d) => {
    const s = obj(v);
    return { model: model(s.model) || d.model, webSearch: bool(s.webSearch, d.webSearch) };
  },
  entry: (v, d) => flags(v, d),
  webSearch: (v, d) => {
    const s = obj(v);
    return {
      companiesPrompt: text(s.companiesPrompt, d.companiesPrompt),
      agenciesPrompt: text(s.agenciesPrompt, d.agenciesPrompt),
      model: model(s.model),
      webSearch: s.webSearch !== false,
      navigate: (() => {
        const n = obj(s.navigate);
        // Missing (settings saved before this step existed) or not a tick: the default (web search off).
        const a = aiPrompt(n, d.navigate);
        return {
          ...a,
          model: typeof n.model === 'string' ? a.model : d.navigate.model,
          webSearch: typeof n.webSearch === 'boolean' || n.webSearch === null ? (n.webSearch as boolean | null) : d.navigate.webSearch,
        };
      })(),
      maxSteps: int(s.maxSteps, d.maxSteps, 1, 60),
      maxPageChars: int(s.maxPageChars, d.maxPageChars, 5_000, 400_000),
      useSearchField: bool(s.useSearchField, d.useSearchField),
      searchFieldWords: words(s.searchFieldWords, d.searchFieldWords),
      locationFieldWords: words(s.locationFieldWords, d.locationFieldWords),
      removalWords: words(s.removalWords, d.removalWords),
      boards: cleanBoards(s.boards, d.boards),
    };
  },
  verify: (v, d) => {
    const s = obj(v);
    const lists = Object.fromEntries(VERIFY_WORD_LISTS.map(({ key }) => [key, words(s[key], d[key])])) as unknown as VerifyWordLists;
    // Missing (settings saved before this AI call existed): the default (cheapest ChatGPT model, web search off).
    const m = obj(s.match);
    const a = aiPrompt(m, d.match);
    const match: VerifyStepSettings['match'] = {
      ...a,
      model: typeof m.model === 'string' ? a.model : d.match.model,
      webSearch: typeof m.webSearch === 'boolean' || m.webSearch === null ? (m.webSearch as boolean | null) : d.match.webSearch,
    };
    return { ...lists, match };
  },
  dbSearch: (v, d) => {
    const s = obj(v);
    return {
      maxAgeDays: int(s.maxAgeDays, d.maxAgeDays, 0, 3650),
      maxLinksPerEntry: int(s.maxLinksPerEntry, d.maxLinksPerEntry, 0, 100_000),
      concurrency: int(s.concurrency, d.concurrency, 1, 20),
      timeoutSec: int(s.timeoutSec, d.timeoutSec, 5, 120),
    };
  },
  dbFilter: (v, d) => {
    const s = obj(v);
    const sen = obj(s.seniorityWords);
    const types = obj(s.jobTypeWords);
    return {
      match: flags(s.match, d.match),
      seniorityWords: Object.fromEntries(SENIORITY_OPTIONS.map((o) => [o.value, words(sen[o.value], d.seniorityWords[o.value], 50)])) as AdminSettings['dbFilter']['seniorityWords'],
      jobTypeWords: Object.fromEntries(JOB_TYPE_OPTIONS.map((o) => [o.value, words(types[o.value], d.jobTypeWords[o.value], 50)])) as AdminSettings['dbFilter']['jobTypeWords'],
    };
  },
  cv: (v, d) => {
    const s = obj(v);
    return { candidateFields: flags(s.candidateFields, d.candidateFields), customise: aiPrompt(s.customise, d.customise), idGeneration: bool(s.idGeneration, d.idGeneration) };
  },
  account: (v, d) => {
    const s = obj(v);
    return {
      enabled: bool(s.enabled, d.enabled),
      codeWaitSec: int(s.codeWaitSec, d.codeWaitSec, CODE_WAIT_MIN, CODE_WAIT_MAX),
      accountNote: text(s.accountNote, d.accountNote),
      verifyEmail: aiPrompt(s.verifyEmail, d.verifyEmail),
    };
  },
  form: (v, d) => {
    const s = obj(v);
    return {
      formFields: flags(s.formFields, d.formFields),
      fill: aiPrompt(s.fill, d.fill),
      systemNote: text(s.systemNote, d.systemNote),
      deepReadNote: text(s.deepReadNote, d.deepReadNote),
      boardNote: text(s.boardNote, d.boardNote),
      maxPages: int(s.maxPages, d.maxPages, MAX_PAGES_MIN, MAX_PAGES_MAX),
    };
  },
  apply: (v, d) => {
    const s = obj(v);
    return { emailApply: bool(s.emailApply, d.emailApply), coverLetter: aiPrompt(s.coverLetter, d.coverLetter) };
  },
  extension: (v, d) => {
    const s = obj(v);
    const syn = obj(s.synonyms);
    return {
      enabled: bool(s.enabled, d.enabled),
      autoDetect: bool(s.autoDetect, d.autoDetect),
      detectThreshold: int(s.detectThreshold, d.detectThreshold, 1, 20),
      applyWords: words(s.applyWords, d.applyWords, 100),
      synonyms: Object.fromEntries(Object.entries(d.synonyms).map(([k, def]) => [k, words(syn[k], def, 50)])) as AdminSettings['extension']['synonyms'],
      sensitiveWords: words(s.sensitiveWords, d.sensitiveWords, 200),
      answer: aiPrompt(s.answer, d.answer),
      tokensPerAiFill: int(s.tokensPerAiFill, d.tokensPerAiFill, 0, 100),
      freeMonthlySubmits: int(s.freeMonthlySubmits, d.freeMonthlySubmits, 0, 100000),
    };
  },
};

export const isAdminStep = (s: string): s is AdminStep => (ADMIN_STEPS as readonly string[]).includes(s);

/** An admin step setting merged with its defaults. `undefined` / null = the defaults. */
export function resolveAdmin<K extends AdminStep>(step: K, value: unknown): AdminSettings[K] {
  const d = ADMIN_DEFAULTS[step]();
  return value == null ? d : CLEANERS[step](value, d);
}
