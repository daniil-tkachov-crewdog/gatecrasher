import {
  CV_RETENTION_OPTIONS,
  CV_STYLE_OPTIONS,
  EMAIL_PROVIDERS,
  EXTENSION_ANSWER_FIELDS,
  JOB_SOURCE_OPTIONS,
  JOB_TYPE_OPTIONS,
  SEARCH_PROCESS_OPTIONS,
  SENIORITY_OPTIONS,
} from '../../shared/contracts';
import { DEFAULTS } from '../defaults';
import type { SettingsSection, SettingsSections } from '../types';
import { bool, int, obj, oneOf, str, type Obj } from './values';

const RESOLVERS: { [K in SettingsSection]: (s: Obj) => SettingsSections[K] } = {
  pdf_cv: (s) => ({ retention: oneOf(s.retention, CV_RETENTION_OPTIONS.map((o) => o.value), DEFAULTS.pdf_cv.retention) }),
  job_source: (s) => ({ source: oneOf(s.source, JOB_SOURCE_OPTIONS.map((o) => o.value), DEFAULTS.job_source.source) }),
  create_account: (s) => ({
    email: str(s.email, '').trim().slice(0, 254),
    generatePassword: bool(s.generatePassword, DEFAULTS.create_account.generatePassword),
  }),
  apply: (s) => ({
    smtpHost: str(s.smtpHost, '').trim().slice(0, 253),
    smtpPort: int(s.smtpPort, DEFAULTS.apply.smtpPort, 1, 65535),
  }),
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
  cv_profile: (s) => ({
    cvText: str(s.cvText, '').slice(0, 50_000),
    customizeCv: bool(s.customizeCv, DEFAULTS.cv_profile.customizeCv),
    cvStyle: oneOf(s.cvStyle, CV_STYLE_OPTIONS.map((o) => o.value), DEFAULTS.cv_profile.cvStyle),
  }),
  personal_info: (s) =>
    Object.fromEntries(Object.keys(DEFAULTS.personal_info).map((k) => [k, str(s[k], '').slice(0, 500)])) as unknown as SettingsSections['personal_info'],
  extension_answers: (s) => ({
    ...(Object.fromEntries(EXTENSION_ANSWER_FIELDS.map((f) => [f.key, str(s[f.key], '').trim().slice(0, 500)])) as Omit<SettingsSections['extension_answers'], 'custom'>),
    custom: (Array.isArray(s.custom) ? s.custom : [])
      .map((c) => obj(c))
      .map((c) => ({ question: str(c.question, '').trim().slice(0, 500), answer: str(c.answer, '').trim().slice(0, 5_000) }))
      .filter((c) => c.question && c.answer)
      .slice(0, 100),
  }),
};

/**
 * A section's saved value merged with its defaults: unknown keys are dropped, wrong types and out-of-range numbers
 * fall back to the default. Used both when loading and to validate what the browser sends.
 */
export function resolveSection<K extends SettingsSection>(section: K, saved: unknown): SettingsSections[K] {
  return RESOLVERS[section](obj(saved));
}

export const isSettingsSection = (s: string): s is SettingsSection => s in RESOLVERS;
