// Typed client for the Gatecrasher backend (/api). Replaces Job Spammer's window.api bridge.
// Sends the user's Supabase access token; the server verifies it on every protected route.
import type {
  AiConnectorInfo,
  AiModelSettings,
  ApplySettings,
  CandidateDataSettings,
  CreateAccountInput,
  CreateAccountSettings,
  CvFile,
  CVProfile,
  DbEntryInput,
  DbState,
  EmailConnectorInfo,
  EmailConnectorInput,
  EntryDataSettings,
  FilterStepSettings,
  FormFieldsSettings,
  JobSource,
  LogEntry,
  SearchCriteria,
  LogType,
  PdfCvSettings,
  PersonalInfo,
  SearchProcess,
  SiteAccount,
  WorkflowReport,
  WorkflowStatus,
  WorkflowTextSetting,
} from '@gatecrasher/scripts/contracts';
import { supabase } from './supabase';

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session) headers.set('Authorization', `Bearer ${data.session.access_token}`);
  if (init.body !== undefined && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  const res = await fetch(`/api${path}`, { ...init, headers });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, (body as { error?: string } | null)?.error ?? res.statusText);
  return body as T;
}

const get = <T>(path: string) => apiFetch<T>(path);
const post = <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) });
const put = <T>(path: string, body: unknown) => apiFetch<T>(path, { method: 'PUT', body: JSON.stringify(body) });

export interface AccountOverview {
  name: string;
  email: string;
  /** Placeholder until billing is wired up. */
  plan: 'free' | 'pro' | 'custom';
  tokens: number;
  /** ISO time the 1-month pause ends, or null when not paused. */
  pausedUntil: string | null;
  stats: { workflows: number; submitted: number; unsuccessful: number; errors: number };
}

export interface Me {
  id: string;
  email: string;
}

/** Everything the Settings → Workflow screen shows, loaded in one request. */
export interface WorkflowSettingsBundle {
  entryData: EntryDataSettings;
  candidateData: CandidateDataSettings;
  formFields: FormFieldsSettings;
  pdfCv: PdfCvSettings;
  filter: FilterStepSettings;
  jobSource: JobSource;
  texts: Record<WorkflowTextSetting, string>;
  aiOptions: Record<WorkflowTextSetting, AiModelSettings>;
  createAccount: CreateAccountSettings;
  apply: ApplySettings;
  /** Chosen on the Dashboard; read-only here. */
  searchProcess: SearchProcess;
}

const del = <T>(path: string) => apiFetch<T>(path, { method: 'DELETE' });

/** One namespace per feature, filled in as tabs are ported. */
export const api = {
  me: () => get<Me>('/me'),
  settings: {
    workflow: () => get<WorkflowSettingsBundle>('/settings/workflow'),
    saveEntryData: (s: EntryDataSettings) => put<EntryDataSettings>('/settings/workflow/entry-data', s),
    saveCandidateData: (s: CandidateDataSettings) => put<CandidateDataSettings>('/settings/workflow/candidate-data', s),
    saveFormFields: (s: FormFieldsSettings) => put<FormFieldsSettings>('/settings/workflow/form-fields', s),
    savePdfCv: (s: PdfCvSettings) => put<PdfCvSettings>('/settings/workflow/pdf-cv', s),
    saveFilter: (s: FilterStepSettings) => put<FilterStepSettings>('/settings/workflow/filter', s),
    saveJobSource: (source: JobSource) => put<JobSource>('/settings/workflow/job-source', { source }),
    saveText: (key: WorkflowTextSetting, body: { value?: string; aiOptions?: AiModelSettings }) =>
      put<{ value?: string; aiOptions?: AiModelSettings }>(`/settings/workflow/text/${key}`, body),
    saveCreateAccount: (input: CreateAccountInput) => put<CreateAccountSettings>('/settings/workflow/create-account', input),
    saveApply: (s: ApplySettings) => put<ApplySettings>('/settings/workflow/apply', s),
    ai: () => get<AiConnectorInfo>('/settings/ai'),
    /** `apiKey` empty = keep the saved key. */
    saveAi: (body: { keyName: string; apiKey: string; model?: string; webSearch?: boolean }) => put<AiConnectorInfo>('/settings/ai', body),
    checkAi: () => post<AiConnectorInfo>('/settings/ai/check'),
    email: () => get<EmailConnectorInfo>('/settings/email'),
    saveEmail: (input: EmailConnectorInput) => put<EmailConnectorInfo>('/settings/email', input),
    syncEmail: () => post<EmailConnectorInfo>('/settings/email/sync'),
    disconnectEmail: () => del<EmailConnectorInfo>('/settings/email'),
  },
  account: {
    overview: () => get<AccountOverview>('/account/overview'),
    saveName: (name: string) => put<{ name: string }>('/account/name', { name }),
    pauseSubscription: () => post<{ pausedUntil: string }>('/account/subscription/pause'),
    deleteAccount: () => del<{ deleted: true }>('/account'),
    personalInfo: () => get<PersonalInfo>('/account/personal-info'),
    savePersonalInfo: (info: PersonalInfo) => put<PersonalInfo>('/account/personal-info', info),
    cvs: () => get<CvFile[]>('/account/storage/cvs'),
    /** Short-lived link to the CV PDF. */
    cvUrl: (id: string) => get<{ url: string }>(`/account/storage/cvs/${encodeURIComponent(id)}/url`),
    reports: () => get<StoredReport[]>('/account/storage/reports'),
    accounts: () => get<SiteAccount[]>('/account/storage/accounts'),
    /** The saved password of a website account. */
    accountPassword: (domain: string, email: string) => post<{ password: string }>('/account/storage/accounts/password', { domain, email }),
  },
  cv: {
    profile: () => get<CVProfile>('/cv/profile'),
    saveProfile: (p: CVProfile) => put<CVProfile>('/cv/profile', p),
    /** The user's own uploaded CV, or null. */
    uploaded: () => get<CvFile | null>('/cv/upload'),
    /** Uploads a PDF/DOCX as the user's own CV, replacing the previous one. */
    upload: (file: File) =>
      apiFetch<CvFile>('/cv/upload', {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) },
      }),
  },
  workflow: {
    dashboard: () => get<Partial<SearchCriteria>>('/workflow/dashboard'),
    saveDashboard: (c: SearchCriteria) => put<Partial<SearchCriteria>>('/workflow/dashboard', c),
    status: () => get<WorkflowState>('/workflow/status'),
    start: (c: SearchCriteria) => post<WorkflowState>('/workflow/start', c),
    enqueue: (jobTitle: string) => post<WorkflowState>('/workflow/enqueue', { jobTitle }),
    pause: () => post<WorkflowState>('/workflow/pause'),
    resume: () => post<WorkflowState>('/workflow/resume'),
    stop: () => post<WorkflowState>('/workflow/stop'),
    select: (urls: string[]) => post<WorkflowState>('/workflow/select', { urls }),
    lastReport: () => get<StoredReport | null>('/workflow/last-report'),
    suggestTitles: (titles: string[]) => post<{ titles: string[] }>('/workflow/suggest-titles', { titles }).then((r) => r.titles),
  },
  logs: {
    list: (before?: string, type?: LogType) => {
      const q = new URLSearchParams();
      if (before) q.set('before', before);
      if (type) q.set('type', type);
      return get<{ entries: LogEntry[]; hasMore: boolean }>(`/logs${q.size ? `?${q}` : ''}`);
    },
    details: (id: string) => get<{ details: string }>(`/logs/${encodeURIComponent(id)}/details`).then((r) => r.details),
  },
  browser: {
    input: (e: BrowserInput) => post<{ ok: boolean }>('/browser/input', e),
    navigate: (url: string) => post<{ ok: boolean }>('/browser/navigate', { url }),
    back: () => post<{ ok: boolean }>('/browser/back'),
    forward: () => post<{ ok: boolean }>('/browser/forward'),
    reload: () => post<{ ok: boolean }>('/browser/reload'),
    home: () => post<{ ok: boolean }>('/browser/home'),
    /** "Done, continue" in the action-required banner. */
    done: () => post<{ ok: boolean }>('/browser/done'),
    /** "Skip this application" in the action-required banner. */
    skip: () => post<{ ok: boolean }>('/browser/skip'),
  },
  database: {
    state: () => get<DbState>('/database'),
    add: (entries: DbEntryInput[]) => post<DbState>('/database', { entries }),
    remove: (ids: string[]) => post<DbState>('/database/remove', { ids }),
    setFrozen: (ids: string[], frozen: boolean) => put<DbState>('/database/frozen', { ids, frozen }),
    sync: () => post<DbState>('/database/sync', {}),
  },
};

/** Dashboard workflow status: job title running now and the queue. */
export interface WorkflowState {
  status: WorkflowStatus;
  current: string;
  queue: string[];
  /** Jobs found, waiting for the user to tick the ones to apply to. */
  pendingJobs: FoundJob[];
}

/** A job advert found by the workflow. */
export interface FoundJob {
  url: string;
  company: string;
  title: string;
  location: string;
}

/** Browser tab state: page address, loading, and the message while the workflow waits for the user. */
export interface BrowserState {
  url: string;
  loading: boolean;
  action: string | null;
  /** The banner also offers "Skip this application". */
  skippable?: boolean;
}

/** Mouse / keyboard input for the Browser tab. x / y are 0..1 of the live view. */
export type BrowserInput =
  | { type: 'mousedown' | 'mouseup' | 'mousemove'; x: number; y: number; button?: 'left' | 'right' | 'middle' }
  | { type: 'wheel'; x: number; y: number; dx: number; dy: number }
  | { type: 'key'; key: string }
  | { type: 'text'; text: string };

/** A saved workflow report with its file title. */
export type StoredReport = WorkflowReport & { title: string };

export const http = { get, post, put };
