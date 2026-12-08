import {
  CV_RETENTION_OPTIONS,
  CV_STYLE_OPTIONS,
  EMAIL_PROVIDERS,
  JOB_SOURCE_OPTIONS,
  JOB_TYPE_OPTIONS,
  SEARCH_PROCESS_OPTIONS,
  SENIORITY_OPTIONS,
  type AiCallSettings,
  type AiModelSettings,
} from '../../shared/contracts';
import { CODE_WAIT_MAX, CODE_WAIT_MIN, DEFAULTS, EMPTY_EXPERIENCE, TEXT_SETTING_KEYS } from '../defaults';
import type { SettingsSection, SettingsSections } from '../types';

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
const str = (v: unknown, d: string): string => (typeof v === 'string' ? v : d);
const int = (v: unknown, d: number, min = 1, max = Number.MAX_SAFE_INTEGER): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d;
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);

/** Keeps only the known boolean flags of a field-toggle section; missing flags fall back to the default (on). */
function flags<T extends Record<string, boolean>>(saved: Obj, d: T): T {
  return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, bool(saved[k], v)])) as T;
}

function aiCall(saved: unknown, d: AiCallSettings): AiCallSettings {
  const s = obj(saved);
  return { prompt: str(s.prompt, d.prompt), model: str(s.model, d.model), webSearch: bool(s.webSearch, d.webSearch) };
}

function aiModel(saved: unknown): AiModelSettings {
  const s = obj(saved);
  return { model: str(s.model, ''), webSearch: typeof s.webSearch === 'boolean' ? s.webSearch : null };
}

const RESOLVERS: { [K in SettingsSection]: (s: Obj) => SettingsSections[K] } = {
  entry_data: (s) => flags(s, DEFAULTS.entry_data),
  candidate_data: (s) => flags(s, DEFAULTS.candidate_data),
  form_fields: (s) => flags(s, DEFAULTS.form_fields),
  pdf_cv: (s) => ({
    idGeneration: bool(s.idGeneration, DEFAULTS.pdf_cv.idGeneration),
    retention: oneOf(s.retention, CV_RETENTION_OPTIONS.map((o) => o.value), DEFAULTS.pdf_cv.retention),
  }),
  filter: (s) => {
    const d = DEFAULTS.filter;
    return {
      maxUrls: int(s.maxUrls, d.maxUrls),
      aiCheck: aiCall(s.aiCheck, d.aiCheck),
      timeoutSec: int(s.timeoutSec, d.timeoutSec),
      concurrency: int(s.concurrency, d.concurrency),
      aiKeep: aiCall(s.aiKeep, d.aiKeep),
    };
  },
  job_source: (s) => ({ source: oneOf(s.source, JOB_SOURCE_OPTIONS.map((o) => o.value), DEFAULTS.job_source.source) }),
  text_settings: (s) =>
    Object.fromEntries(TEXT_SETTING_KEYS.map((k) => [k, str(s[k], DEFAULTS.text_settings[k])])) as SettingsSections['text_settings'],
  ai_options: (s) => Object.fromEntries(TEXT_SETTING_KEYS.map((k) => [k, aiModel(s[k])])) as SettingsSections['ai_options'],
  create_account: (s) => ({
    enabled: bool(s.enabled, DEFAULTS.create_account.enabled),
    email: str(s.email, '').trim().slice(0, 254),
    generatePassword: bool(s.generatePassword, DEFAULTS.create_account.generatePassword),
    codeWaitSec: int(s.codeWaitSec, DEFAULTS.create_account.codeWaitSec, CODE_WAIT_MIN, CODE_WAIT_MAX),
  }),
  apply: (s) => ({
    emailApply: bool(s.emailApply, DEFAULTS.apply.emailApply),
    smtpHost: str(s.smtpHost, '').trim().slice(0, 253),
    smtpPort: int(s.smtpPort, DEFAULTS.apply.smtpPort, 1, 65535),
  }),
  ai_connector: (s) => {
    const d = DEFAULTS.ai_connector;
    return {
      keyName: str(s.keyName, d.keyName),
      maskedKey: str(s.maskedKey, d.maskedKey),
      model: str(s.model, d.model),
      webSearch: bool(s.webSearch, d.webSearch),
      status: oneOf(s.status, ['missing', 'checking', 'connected', 'invalid', 'unverified'] as const, d.status),
      message: str(s.message, d.message),
      models: Array.isArray(s.models) ? s.models.filter((m): m is string => typeof m === 'string') : d.models,
    };
  },
  email_connector: (s) => {
    const d = DEFAULTS.email_connector;
    return {
      provider: oneOf(s.provider, EMAIL_PROVIDERS.map((p) => p.value), d.provider),
      email: str(s.email, d.email),
      host: str(s.host, d.host),
      port: int(s.port, d.port, 1, 65535),
      status: oneOf(s.status, ['missing', 'checking', 'connected', 'invalid', 'unverified'] as const, d.status),
      message: str(s.message, d.message),
      lastSyncAt: typeof s.lastSyncAt === 'number' ? s.lastSyncAt : null,
      messages: Array.isArray(s.messages) ? (s.messages as SettingsSections['email_connector']['messages']) : d.messages,
    };
  },
  dashboard: (s) => {
    const strList = (v: unknown, max = 50): string[] =>
      [...new Set((Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string').map((x) => x.trim().slice(0, 200)).filter(Boolean))].slice(0, max);
    const pickList = <T extends string>(v: unknown, allowed: readonly T[]): T[] => strList(v).filter((x): x is T => allowed.includes(x as T));
    return {
      jobTitles: strList(s.jobTitles),
      location: str(s.location, '').slice(0, 300),
      companies: strList(s.companies, 200),
      jobTypes: pickList(s.jobTypes, JOB_TYPE_OPTIONS.map((o) => o.value)),
      seniority: pickList(s.seniority, SENIORITY_OPTIONS.map((o) => o.value)),
      sector: str(s.sector, '').slice(0, 300),
      companyCount: int(s.companyCount, 10, 1, 100),
      searchProcess: oneOf(s.searchProcess, SEARCH_PROCESS_OPTIONS.map((o) => o.value), 'ai'),
      chooseJobs: s.chooseJobs === true,
    };
  },
  cv_profile: (s) => {
    const d = DEFAULTS.cv_profile;
    const text = (k: 'name' | 'phone' | 'email' | 'linkedin' | 'location' | 'nationality' | 'education' | 'certificates' | 'languages', max = 5000) => str(s[k], d[k]).slice(0, max);
    const exp = (Array.isArray(s.experience) ? s.experience : []).slice(0, 30).map((e) => {
      const x = obj(e);
      return {
        jobTitle: str(x.jobTitle, '').slice(0, 300),
        companyName: str(x.companyName, '').slice(0, 300),
        location: str(x.location, '').slice(0, 300),
        companyDescription: str(x.companyDescription, '').slice(0, 5000),
        role: str(x.role, '').slice(0, 10000),
        aiGenerateRole: bool(x.aiGenerateRole, false),
        years: str(x.years, '').slice(0, 20),
      };
    });
    return {
      name: text('name', 300),
      phone: text('phone', 100),
      email: text('email', 300),
      linkedin: text('linkedin', 500),
      location: text('location', 300),
      nationality: text('nationality', 300),
      experience: exp.length ? exp : [EMPTY_EXPERIENCE],
      education: text('education'),
      certificates: text('certificates'),
      languages: text('languages'),
      skills: (Array.isArray(s.skills) ? s.skills : []).filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim().slice(0, 100)).slice(0, 200),
      careerChangeMode: bool(s.careerChangeMode, d.careerChangeMode),
      cvStyle: oneOf(s.cvStyle, CV_STYLE_OPTIONS.map((o) => o.value), d.cvStyle),
    };
  },
  personal_info: (s) =>
    Object.fromEntries(Object.keys(DEFAULTS.personal_info).map((k) => [k, str(s[k], '').slice(0, 500)])) as unknown as SettingsSections['personal_info'],
};

/**
 * A section's saved value merged with its defaults: unknown keys are dropped, wrong types and out-of-range numbers
 * fall back to the default. Used both when loading and to validate what the browser sends.
 */
export function resolveSection<K extends SettingsSection>(section: K, saved: unknown): SettingsSections[K] {
  return RESOLVERS[section](obj(saved));
}

export const isSettingsSection = (s: string): s is SettingsSection => s in RESOLVERS;
