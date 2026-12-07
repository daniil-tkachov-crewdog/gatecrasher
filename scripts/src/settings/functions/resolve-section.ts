import {
  CV_RETENTION_OPTIONS,
  EMAIL_PROVIDERS,
  JOB_SOURCE_OPTIONS,
  type AiCallSettings,
  type AiModelSettings,
} from '../../shared/contracts';
import { CODE_WAIT_MAX, CODE_WAIT_MIN, DEFAULTS, TEXT_SETTING_KEYS } from '../defaults';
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
    codeWaitSec: int(s.codeWaitSec, DEFAULTS.create_account.codeWaitSec, CODE_WAIT_MIN, CODE_WAIT_MAX),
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
  dashboard: (s) => s as SettingsSections['dashboard'],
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
