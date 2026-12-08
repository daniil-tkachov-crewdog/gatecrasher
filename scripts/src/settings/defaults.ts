// Default values of every settings section (ported from Job Spammer core/workflow/workflowSettings.ts and friends).
import {
  CANDIDATE_FIELD_OPTIONS,
  CAREER_LINKS_PROMPT_TEMPLATE,
  AGENCY_SOURCES_PROMPT_TEMPLATE,
  APPLY_FORM_PROMPT_TEMPLATE,
  COVER_LETTER_PROMPT_TEMPLATE,
  CUSTOMISE_CV_PROMPT_TEMPLATE,
  ENTRY_FIELD_OPTIONS,
  FORM_FIELD_OPTIONS,
  JOB_LINKS_PROMPT_TEMPLATE,
  JOB_SOURCES_PROMPT_TEMPLATE,
  KEEP_PAGES_PROMPT_TEMPLATE,
  SEARCH_QUERY_TEMPLATE,
  VERIFY_JOBS_PROMPT_TEMPLATE,
  type WorkflowTextSetting,
} from '../shared/contracts';
import type { SettingsSections } from './types';

const allOn = <T extends string>(options: { value: T }[]) => Object.fromEntries(options.map((o) => [o.value, true])) as Record<T, boolean>;

/** Label (for logs) and default value of each editable text setting. */
export const TEXT_SETTINGS: Record<WorkflowTextSetting, { label: string; default: string }> = {
  searchQuery: { label: 'Google search query', default: SEARCH_QUERY_TEMPLATE },
  jobSourcesPrompt: { label: 'Identify job sources prompt', default: JOB_SOURCES_PROMPT_TEMPLATE },
  agencySourcesPrompt: { label: 'Identify recruitment agencies prompt', default: AGENCY_SOURCES_PROMPT_TEMPLATE },
  jobLinksPrompt: { label: 'Run web search: pick job adverts prompt', default: JOB_LINKS_PROMPT_TEMPLATE },
  verifyJobsPrompt: { label: 'Scripted search: verify job adverts prompt', default: VERIFY_JOBS_PROMPT_TEMPLATE },
  customiseCvPrompt: { label: 'Customise the CV prompt', default: CUSTOMISE_CV_PROMPT_TEMPLATE },
  applyFormPrompt: { label: 'Fill up the forms prompt', default: APPLY_FORM_PROMPT_TEMPLATE },
  coverLetterPrompt: { label: 'Apply by email: cover letter prompt', default: COVER_LETTER_PROMPT_TEMPLATE },
};

export const TEXT_SETTING_KEYS = Object.keys(TEXT_SETTINGS) as WorkflowTextSetting[];

/** "Create an account": allowed wait for the verification email, seconds. */
export const CODE_WAIT_MIN = 30;
export const CODE_WAIT_MAX = 900;

export const EMPTY_EXPERIENCE = { jobTitle: '', companyName: '', location: '', companyDescription: '', role: '', aiGenerateRole: false, years: '' };

export const DEFAULTS: SettingsSections = {
  entry_data: allOn(ENTRY_FIELD_OPTIONS),
  candidate_data: allOn(CANDIDATE_FIELD_OPTIONS),
  form_fields: allOn(FORM_FIELD_OPTIONS),
  pdf_cv: { idGeneration: true, retention: '30d' },
  filter: {
    maxUrls: 300,
    aiCheck: { prompt: CAREER_LINKS_PROMPT_TEMPLATE, model: '', webSearch: false },
    timeoutSec: 15,
    concurrency: 6,
    aiKeep: { prompt: KEEP_PAGES_PROMPT_TEMPLATE, model: '', webSearch: false },
  },
  job_source: { source: 'companies' },
  text_settings: Object.fromEntries(TEXT_SETTING_KEYS.map((k) => [k, TEXT_SETTINGS[k].default])) as Record<WorkflowTextSetting, string>,
  ai_options: Object.fromEntries(TEXT_SETTING_KEYS.map((k) => [k, { model: '', webSearch: null }])) as SettingsSections['ai_options'],
  create_account: { enabled: true, email: '', generatePassword: false, codeWaitSec: 120 },
  apply: { emailApply: true, smtpHost: '', smtpPort: 465 },
  ai_connector: { keyName: '', maskedKey: '', model: '', webSearch: true, status: 'missing', message: '', models: [] },
  email_connector: { provider: 'gmail', email: '', host: '', port: 993, status: 'missing', message: '', lastSyncAt: null, messages: [] },
  dashboard: {},
  cv_profile: {
    name: '',
    phone: '',
    email: '',
    linkedin: '',
    location: '',
    nationality: '',
    experience: [EMPTY_EXPERIENCE],
    education: '',
    certificates: '',
    languages: '',
    skills: [],
    careerChangeMode: true,
    cvStyle: 'classic',
  },
  personal_info: Object.fromEntries(FORM_FIELD_OPTIONS.map((o) => [o.value, ''])) as unknown as SettingsSections['personal_info'],
};
