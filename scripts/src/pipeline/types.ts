// Contracts of the workflow engine (Dashboard → Start). The server builds a WorkflowContext per run; the steps in
// job-search/ and cv/ only use what it gives them (logs, AI, settings, browser page, database).
import type { Page } from 'playwright-core';
import type { JsonFormat } from '../shared/ai';
import type { Db } from '../shared/db';
import type { MailboxCredentials } from '../email/types';
import type { CreateAccountStored } from '../settings/types';
import type {
  AiModelSettings,
  ApplySettings,
  EmailProvider,
  FormFieldsSettings,
  PersonalInfo,
  CandidateDataSettings,
  CVProfile,
  DbEntry,
  EntryDataSettings,
  FilterStepSettings,
  JobSource,
  LogType,
  PdfCvSettings,
  TaskOutcome,
  WorkflowTextSetting,
  VerifyStepSettings,
} from '../shared/contracts';

export interface StepLog {
  /** Stamps the end time. Optional new message/details replace the current ones. No-op if already ended. */
  end(outcome?: TaskOutcome, update?: { message?: string; details?: string }): Promise<void>;
}

export interface WorkflowLog {
  add(type: LogType, message: string, details?: string): Promise<void>;
  /** Timed entry (the Logs tab counts its duration until `end()`). */
  task(type: LogType, message: string, details?: string): Promise<StepLog>;
}

export interface AiAnswer {
  model: string;
  output: string;
  webSearch: boolean;
}

export interface AiAskOptions {
  format?: JsonFormat;
  /** '' / undefined = AI connector model. */
  model?: string;
  webSearch?: boolean;
}

/** Settings read once when a run starts. */
export interface WorkflowSettingsData {
  source: JobSource;
  entryData: EntryDataSettings;
  /** Admin → Workflow → Web search: website scan link removal words. */
  linkRemovalWords: string[];
  /** Admin → Workflow → Job verification: keyword lists. */
  verify: VerifyStepSettings;
  candidateData: CandidateDataSettings;
  pdfCv: PdfCvSettings;
  filter: FilterStepSettings;
  texts: Record<WorkflowTextSetting, string>;
  aiOptions: Record<WorkflowTextSetting, AiModelSettings>;
  cvProfile: CVProfile | null;
  application: ApplicationSetup;
}

/** Settings of the Application stage (Create an account → Fill the application form → Apply), read when a run starts. */
export interface ApplicationSetup {
  formFields: FormFieldsSettings;
  personalInfo: PersonalInfo;
  /** "Create an account" step; `password` = the fixed password ('' if none saved). */
  account: CreateAccountStored & { password: string };
  /** Email Connector mailbox, null if none is connected. */
  mailbox: (MailboxCredentials & { provider: EmailProvider }) | null;
  apply: ApplySettings;
}

/** How the user answered an "I'm stuck" request in the Browser tab. */
export type UserHelp = 'done' | 'skip' | 'timeout' | 'stopped';

export interface WorkflowContext {
  userId: string;
  db: Db;
  signal: AbortSignal;
  /** Waits while paused. False = the run was stopped. */
  checkpoint(): Promise<boolean>;
  log: WorkflowLog;
  /** One AI call with the user's connector (stopped with the run). */
  ai(prompt: string, opts?: AiAskOptions): Promise<AiAnswer>;
  settings: WorkflowSettingsData;
  /** The user's browser tab (shown live in the Browser tab; opened on first use, kept between runs). */
  page(): Promise<Page>;
  /**
   * Shows the "Action required" banner in the Browser tab and waits until the user clicks "Done" (or "Skip this
   * application" when `skippable`), `isDone()` is true (checked every 2 s), `timeoutMs` passes or the run is stopped.
   */
  waitForUser(message: string, isDone: () => Promise<boolean>, opts?: { timeoutMs?: number; skippable?: boolean }): Promise<UserHelp>;
  /** Stops the whole workflow (queued job titles too), like the Stop button. */
  stopWorkflow(reason: string): Promise<void>;
  /** Encrypts / decrypts website account passwords (server key). */
  secrets: { encrypt(plain: string): string; decrypt(cipher: string): string };
  /** Database tab entries (company_sources). */
  databaseEntries(): Promise<DbEntry[]>;
  /** Shows the found jobs on the Dashboard and waits for the user's pick. Null = the run was stopped. */
  chooseJobs?(jobs: JobAdvert[]): Promise<JobAdvert[] | null>;
}

/** A job advert found by the Job Search stage. */
export interface JobAdvert {
  url: string;
  company: string;
  /** Job title / location from the page, '' if unknown. */
  title: string;
  location: string;
}

/** Company / agency website from "Identify job sources". */
export interface SourceCompany {
  name: string;
  domain: string;
  /** Direct careers/jobs page URL ('' if the AI gave none). */
  careersUrl: string;
}
