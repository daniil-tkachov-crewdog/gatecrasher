// Default values of every per-user settings section and of every admin step setting.
import {
  AGENCY_SOURCES_PROMPT_TEMPLATE,
  APPLY_FORM_PROMPT_TEMPLATE,
  APPLY_SYSTEM_NOTE,
  BOARD_NOTE_TEMPLATE,
  CANDIDATE_FIELD_OPTIONS,
  COVER_LETTER_PROMPT_TEMPLATE,
  CREATE_ACCOUNT_NOTE_TEMPLATE,
  CUSTOMISE_CV_PROMPT_TEMPLATE,
  DEEP_READ_NOTE_TEMPLATE,
  DEFAULT_JOB_BOARDS,
  DEFAULT_JOB_TYPE_WORDS,
  DEFAULT_LINK_REMOVAL_WORDS,
  DEFAULT_SENIORITY_WORDS,
  ENTRY_FIELD_OPTIONS,
  FORM_FIELD_OPTIONS,
  VERIFY_EMAIL_PROMPT_TEMPLATE,
  WEB_SEARCH_COMPANIES_PROMPT_TEMPLATE,
  WEBSITE_NAVIGATE_PROMPT_TEMPLATE,
  DEFAULT_SEARCH_FIELD_WORDS,
  DEFAULT_LOCATION_FIELD_WORDS,
  defaultVerifySettings,
  DEFAULT_EXTENSION_APPLY_WORDS,
  DEFAULT_EXTENSION_SENSITIVE_WORDS,
  DEFAULT_EXTENSION_SYNONYMS,
  EXTENSION_ANSWER_FIELDS,
  EXTENSION_ANSWER_PROMPT_TEMPLATE,
  type AdminSettings,
  type AdminStep,
} from '../shared/contracts';
import type { SettingsSections } from './types';

const allOn = <T extends string>(options: { value: T }[]) => Object.fromEntries(options.map((o) => [o.value, true])) as Record<T, boolean>;

/** "Create an account": allowed wait for the verification email, seconds. */
export const CODE_WAIT_MIN = 30;
export const CODE_WAIT_MAX = 900;
/** "Fill the application form": allowed pages per application. */
export const MAX_PAGES_MIN = 5;
export const MAX_PAGES_MAX = 100;


export const DEFAULTS: SettingsSections = {
  pdf_cv: { retention: '30d' },
  job_source: { source: 'companies' },
  create_account: { email: '', generatePassword: false },
  apply: { smtpHost: '', smtpPort: 465 },
  email_connector: { provider: 'gmail', email: '', host: '', port: 993, status: 'missing', message: '', lastSyncAt: null, messages: [] },
  dashboard: {},
  cv_profile: { cvText: '', customizeCv: true, cvStyle: 'classic' },
  personal_info: Object.fromEntries(FORM_FIELD_OPTIONS.map((o) => [o.value, ''])) as unknown as SettingsSections['personal_info'],
  extension_answers: { ...(Object.fromEntries(EXTENSION_ANSWER_FIELDS.map((f) => [f.key, ''])) as Omit<SettingsSections['extension_answers'], 'custom'>), custom: [] },
};

/** Default value of each admin step setting (fresh objects every call). */
export const ADMIN_DEFAULTS: { [K in AdminStep]: () => AdminSettings[K] } = {
  ai: () => ({ model: 'gpt-6-luna', webSearch: true }),
  entry: () => allOn(ENTRY_FIELD_OPTIONS),
  webSearch: () => ({
    companiesPrompt: WEB_SEARCH_COMPANIES_PROMPT_TEMPLATE,
    agenciesPrompt: AGENCY_SOURCES_PROMPT_TEMPLATE,
    // Gemini searches Google's own index: the best at finding companies hiring now.
    model: 'gemini-pro-latest',
    webSearch: true,
    // Web search off: the AI only reads the links it is given.
    navigate: { prompt: WEBSITE_NAVIGATE_PROMPT_TEMPLATE, model: 'gpt-6-luna', webSearch: false },
    maxSteps: 20,
    maxPageChars: 60_000,
    useSearchField: true,
    searchFieldWords: [...DEFAULT_SEARCH_FIELD_WORDS],
    locationFieldWords: [...DEFAULT_LOCATION_FIELD_WORDS],
    removalWords: [...DEFAULT_LINK_REMOVAL_WORDS],
    boards: DEFAULT_JOB_BOARDS.map((b) => ({ ...b })),
  }),
  verify: defaultVerifySettings,
  dbSearch: () => ({ maxAgeDays: 0, maxLinksPerEntry: 0, concurrency: 6, timeoutSec: 20 }),
  dbFilter: () => ({
    match: { jobTitle: true, location: true, seniority: true, jobTypes: true, sector: false },
    seniorityWords: Object.fromEntries(Object.entries(DEFAULT_SENIORITY_WORDS).map(([k, v]) => [k, [...v]])) as AdminSettings['dbFilter']['seniorityWords'],
    jobTypeWords: Object.fromEntries(Object.entries(DEFAULT_JOB_TYPE_WORDS).map(([k, v]) => [k, [...v]])) as AdminSettings['dbFilter']['jobTypeWords'],
  }),
  cv: () => ({ candidateFields: allOn(CANDIDATE_FIELD_OPTIONS), customise: { prompt: CUSTOMISE_CV_PROMPT_TEMPLATE, model: '', webSearch: null }, idGeneration: true }),
  account: () => ({ enabled: true, codeWaitSec: 120, accountNote: CREATE_ACCOUNT_NOTE_TEMPLATE, verifyEmail: { prompt: VERIFY_EMAIL_PROMPT_TEMPLATE, model: '', webSearch: null } }),
  form: () => ({
    formFields: allOn(FORM_FIELD_OPTIONS),
    fill: { prompt: APPLY_FORM_PROMPT_TEMPLATE, model: '', webSearch: null },
    systemNote: APPLY_SYSTEM_NOTE,
    deepReadNote: DEEP_READ_NOTE_TEMPLATE,
    boardNote: BOARD_NOTE_TEMPLATE,
    maxPages: 40,
  }),
  apply: () => ({ emailApply: true, coverLetter: { prompt: COVER_LETTER_PROMPT_TEMPLATE, model: '', webSearch: null } }),
  extension: () => ({
    enabled: true,
    autoDetect: true,
    detectThreshold: 6,
    applyWords: [...DEFAULT_EXTENSION_APPLY_WORDS],
    synonyms: Object.fromEntries(Object.entries(DEFAULT_EXTENSION_SYNONYMS).map(([k, v]) => [k, [...v]])) as AdminSettings['extension']['synonyms'],
    sensitiveWords: [...DEFAULT_EXTENSION_SENSITIVE_WORDS],
    // Web search off: the answers come from the CV and the page.
    answer: { prompt: EXTENSION_ANSWER_PROMPT_TEMPLATE, model: '', webSearch: false },
    tokensPerAiFill: 0,
    freeMonthlySubmits: 25,
  }),
};
