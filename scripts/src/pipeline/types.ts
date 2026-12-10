// Contracts of the workflow engine (Dashboard → Start). The server builds a WorkflowContext per run; the steps in
// job-search/ and cv/ only use what it gives them (logs, AI, settings, browser page, database).
import type { Page } from 'playwright-core';
import type { JsonFormat } from '../shared/ai';
import type { Db } from '../shared/db';
import type { MailboxCredentials } from '../email/types';
import type { CreateAccountStored } from '../settings/types';
import type {
  AccountStepSettings,
  ApplySettings,
  ApplyStepSettings,
  CvRetention,
  CvStepSettings,
  CVProfile,
  DbEntry,
  DbFilterStepSettings,
  DbSearchStepSettings,
  EmailProvider,
  EntryDataSettings,
  FormStepSettings,
  JobSource,
  LogType,
  PersonalInfo,
  TaskOutcome,
  VerifyStepSettings,
  WebSearchStepSettings,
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
  /** '' / undefined = the admin default model. */
  model?: string;
  webSearch?: boolean;
}

/** Settings read once when a run starts: the admin step settings (Admin → Workflow) and the user's own details. */
export interface WorkflowSettingsData {
  /** Dashboard "Where to look". */
  source: JobSource;
  /** Admin: Dashboard fields used as the entry data. */
  entryData: EntryDataSettings;
  /** Admin: 2.1.1 Web search (prompts, model, link removal words, job boards). */
  webSearch: WebSearchStepSettings;
  /** Admin: 2.1.2 / 2.2.3 Job verification keyword lists. */
  verify: VerifyStepSettings;
  /** Admin: 2.2.1 Database search. */
  dbSearch: DbSearchStepSettings;
  /** Admin: 2.2.2 Filter out unsuitable jobs. */
  dbFilter: DbFilterStepSettings;
  /** Admin: 3 CV generation. */
  cv: CvStepSettings;
  /** Admin: 4 Create an account. */
  account: AccountStepSettings;
  /** Admin: 5 Fill the application form. */
  form: FormStepSettings;
  /** Admin: 6 Apply. */
  apply: ApplyStepSettings;
  /** User (Settings → Applications): how long generated CVs are kept. */
  cvRetention: CvRetention;
  cvProfile: CVProfile | null;
  application: ApplicationSetup;
}

/** The user's own details for the Application stage, read when a run starts. */
export interface ApplicationSetup {
  personalInfo: PersonalInfo;
  /** Website account email / password mode; `password` = the fixed password ('' if none saved). */
  account: CreateAccountStored & { password: string };
  /** Email Connector mailbox, null if none is connected. */
  mailbox: (MailboxCredentials & { provider: EmailProvider }) | null;
  /** SMTP server for applying by email. */
  smtp: ApplySettings;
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
  /** One AI call with the app's AI key and the admin default model (stopped with the run). */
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
  /** Set when the advert was found on a job board (Where to look = Job boards). */
  board?: { name: string; applyOnBoard: boolean };
}

/** Company / agency website from "Identify job sources". */
export interface SourceCompany {
  name: string;
  domain: string;
  /** Direct careers/jobs page URL ('' if the AI gave none). */
  careersUrl: string;
}
