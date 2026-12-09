// Shared data types used by the web app, the server and the pipeline (ported from Job Spammer Pro src/shared/types.ts).
// Keep this file free of runtime code so the browser can import it safely.

export type JobType = 'full-time' | 'part-time' | 'remote' | 'on-site' | 'hybrid' | 'contract'

export type Seniority = 'trainee' | 'entry' | 'junior' | 'mid' | 'senior' | 'lead'

/** Where the Job Search stage looks (Settings → Workflow → "Where to look"), one at a time. */
export type JobSource = 'companies' | 'agencies'

/** What the user wants to search for (Dashboard form). */
export interface SearchCriteria {
  /** Job title of the current workflow run (one of jobTitles). */
  jobTitle: string
  /** Job titles queued on the Dashboard: each one runs its own workflow, one after another. */
  jobTitles: string[]
  location: string
  companies: string[]
  jobTypes: JobType[]
  seniority: Seniority[]
  /** Business sector the user wants to work in (optional), e.g. Hospitality. */
  sector: string
  /** How many companies the AI should find in the "Identify job sources" step. */
  companyCount: number
  /** Which branch runs the Job Search stage: scripted or AI-based. */
  searchProcess: SearchProcess
  /** True = after the Job Search stage the run waits for the user to tick the jobs to apply to on the Dashboard. */
  chooseJobs?: boolean
}

/** Job Search stage branch chosen on the Dashboard. */
export type SearchProcess = 'scripted' | 'ai' | 'database'

/** Dashboard fields the user can include in / exclude from the job search. */
export type EntryField = Exclude<keyof SearchCriteria, 'companyCount' | 'searchProcess' | 'jobTitles'>

/** Editable text settings of workflow steps. */
export type WorkflowTextSetting =
  | 'searchQuery'
  | 'jobSourcesPrompt'
  | 'agencySourcesPrompt'
  | 'jobLinksPrompt'
  | 'verifyJobsPrompt'
  | 'customiseCvPrompt'
  | 'applyFormPrompt'
  | 'coverLetterPrompt'

/** Settings for the "Get the entry data" step: true = the field is used in the search. */
export type EntryDataSettings = Record<EntryField, boolean>

/** Admin settings of the "Web search" step (Admin → Workflow). */
export interface WebSearchStepSettings {
  /** AI prompt that finds the companies and their websites. {X} placeholders come from the entry data. */
  companiesPrompt: string
  /** OpenAI model for this call; '' = each user's AI connector model. */
  model: string
  /** Lets the AI use web search for this call. */
  webSearch: boolean
  /** Website scan: a link is removed when its path contains any of these words. */
  removalWords: string[]
}

/** CV tab fields that can be used in CV generation ("Get candidate's data" step). */
export type CandidateField =
  | 'name'
  | 'phone'
  | 'email'
  | 'linkedin'
  | 'location'
  | 'nationality'
  | 'jobTitle'
  | 'companyName'
  | 'companyLocation'
  | 'companyDescription'
  | 'role'
  | 'years'
  | 'education'
  | 'certificates'
  | 'languages'
  | 'skills'
  | 'careerChangeMode'

/** Which CV tab fields are used in CV generation. */
export type CandidateDataSettings = Record<CandidateField, boolean>

export type WorkflowStatus = 'idle' | 'running' | 'paused'

export type LogType = 'system' | 'search' | 'link' | 'data' | 'ai' | 'ai-match' | 'cv' | 'action-required' | 'apply' | 'error'

export type TaskOutcome = 'done' | 'failed' | 'stopped' | 'interrupted'

/** One line in the Logs screen. Timed tasks have `startedAt`; while `endedAt` is missing the UI shows a live timer. */
export interface LogEntry {
  id: string
  timestamp: number
  type: LogType
  message: string
  details?: string
  /** UI copies only: `details` is a cut preview; the full text comes from `api.logs.details(id)`. */
  detailsTruncated?: boolean
  startedAt?: number
  endedAt?: number
  outcome?: TaskOutcome
}

/** How a workflow run ended (Dashboard report). */
export type ReportOutcome = 'completed' | 'stopped' | 'failed'

/** Result of one row in the Dashboard report. "no-jobs" = a company where no job advert was found. */
export type ReportJobStatus = 'submitted' | 'unsuccessful' | 'action-required' | 'not-processed' | 'no-jobs'

export interface ReportJob {
  company: string
  /** Company home page, e.g. https://company.com ('' if unknown). */
  homePage: string
  /** Job advert URL ('' for "no-jobs" rows). */
  url: string
  /** Job title / location from the page, '' if unknown. */
  title: string
  status: ReportJobStatus
  /** Why it was not successful (or a short note). */
  reason: string
}

/** An error or "action required" log entry written during the run. */
export interface ReportIssue {
  time: number
  type: 'error' | 'action-required'
  message: string
  details?: string
}

/** Summary of one workflow run, shown under the Dashboard and saved to the 'reports' bucket. */
export interface WorkflowReport {
  id: string
  startedAt: number
  finishedAt: number
  outcome: ReportOutcome
  criteria: { jobTitle: string; location: string; companies: string[]; searchProcess: SearchProcess }
  stats: {
    companies: number
    companiesWithJobs: number
    jobAdverts: number
    submitted: number
    unsuccessful: number
    actionRequired: number
    notProcessed: number
    errors: number
  }
  jobs: ReportJob[]
  issues: ReportIssue[]
  /** Object path in the 'reports' Storage bucket ('' if saving failed). */
  storagePath: string
}

/** Answers to personal / diversity questions in application forms (Account → Personal Information). */
export interface PersonalInfo {
  /** LinkedIn profile URL. */
  linkedin: string
  gender: string
  genderSameAsBirth: string
  pronouns: string
  sexuality: string
  nationality: string
  ethnicity: string
  age: string
  religion: string
  maritalStatus: string
  disability: string
  veteranStatus: string
  caringResponsibilities: string
  socioEconomicBackground: string
}

/** Personal Information fields that can be used to fill application forms ("Fill up the forms" step). */
export type FormField = keyof PersonalInfo

/** Which Personal Information fields are used to fill application forms. */
export type FormFieldsSettings = Record<FormField, boolean>

/** A generated CV PDF listed in Account → Storage. */
export interface CvFile {
  id: string
  fileName: string
  /** Object path in the 'cvs' Storage bucket. */
  storagePath: string
  /** Job description the CV was customised against. */
  jobDescription: string
  /** Job advert the CV was made for. */
  jobUrl?: string
  createdAt: number
}

/** How long generated CVs are kept. */
export type CvRetention = 'after-application' | '7d' | '14d' | '30d' | '3m' | '6m'

/** Look of the generated PDF CV (CV creation screen). */
export type CvStyle = 'classic' | 'sidebar' | 'minimal' | 'executive' | 'banner' | 'timeline' | 'grid' | 'compact' | 'creative' | 'elegant'

/** Settings of the "Generate PDF customised CV" workflow step. */
export interface PdfCvSettings {
  /** Add a unique ID to the file name: "Fullname-ID.pdf". */
  idGeneration: boolean
  retention: CvRetention
}

/** One AI call of a workflow step: editable prompt, model ('' = the model saved in AI connectors), web search on/off. */
export interface AiCallSettings {
  prompt: string
  model: string
  webSearch: boolean
}

/** Model + web search of a prompt-only step. model '' / webSearch null = the AI connector's saved value. */
export interface AiModelSettings {
  model: string
  webSearch: boolean | null
}

/** Settings of the Scripted search step "Filter out potential job adverts" (one block per inner step). */
export interface FilterStepSettings {
  /** 1. Collect URLs: max URLs collected per company. */
  maxUrls: number
  /** 2. AI check: keeps only URLs that lead to career pages. */
  aiCheck: AiCallSettings
  /** 3. Read each page: seconds to wait for each page. */
  timeoutSec: number
  /** 3. Read each page: pages read at the same time. */
  concurrency: number
  /** 4. Decide whether to keep each page (AI). */
  aiKeep: AiCallSettings
}

/** User profile used to generate CVs (CV screen). */
export interface CVProfile {
  name: string
  phone: string
  email: string
  /** LinkedIn profile URL. */
  linkedin: string
  location: string
  nationality: string
  /** Work experience blocks; the first one is the latest company. */
  experience: CVExperience[]
  education: string
  certificates: string
  languages: string
  /** Skills typed in by the user; always put on the CV, AI adds more on top. */
  skills: string[]
  /** AI writes the CV assuming no experience in the target field. */
  careerChangeMode: boolean
  /** Style every generated CV is rendered in. */
  cvStyle: CvStyle
}

/** One company block on the CV screen. */
export interface CVExperience {
  jobTitle: string
  companyName: string
  location: string
  companyDescription: string
  role: string
  /** When true, AI writes the role description instead of `role`. */
  aiGenerateRole: boolean
  years: string
}

/** OpenAI connection state shown by the AI connectors status dot. */
export type AiConnectionStatus = 'missing' | 'checking' | 'connected' | 'invalid' | 'unverified'

/** AI connector info sent to the UI. The full API key never leaves the server. */
export interface AiConnectorInfo {
  keyName: string
  maskedKey: string
  status: AiConnectionStatus
  message?: string
  /** Selected OpenAI model id ('' = none chosen yet). */
  model: string
  /** Model ids available for the saved key (empty until the connection is checked). */
  models: string[]
  /** Let the AI model search the internet itself (OpenAI web search tool). */
  webSearch: boolean
}

/** Email providers offered in Settings → Email Connector ('custom' = any IMAP server). */
export type EmailProvider = 'gmail' | 'outlook' | 'yahoo' | 'icloud' | 'custom'

export type EmailConnectionStatus = 'missing' | 'checking' | 'connected' | 'invalid' | 'unverified'

/** One inbox message as shown in the UI (headers only). */
export interface EmailMessage {
  uid: number
  from: string
  subject: string
  /** Epoch ms. */
  date: number
}

/** Email connector settings sent by the UI. `password` empty = keep the saved one. */
export interface EmailConnectorInput {
  provider: EmailProvider
  email: string
  password: string
  /** Used only for 'custom'. */
  host: string
  port: number
}

/** Email connector info sent to the UI. The password never leaves the server. */
export interface EmailConnectorInfo {
  provider: EmailProvider
  email: string
  host: string
  port: number
  hasPassword: boolean
  status: EmailConnectionStatus
  message?: string
  /** Epoch ms of the last successful sync, or null. */
  lastSyncAt: number | null
  syncing: boolean
  /** Newest first. */
  messages: EmailMessage[]
}

/** "Create an account" step settings sent to the UI. The password never leaves the server. */
export interface CreateAccountSettings {
  enabled: boolean
  /** Email used for every new account ('' = the Email Connector address). */
  email: string
  hasPassword: boolean
  /** True = the app makes a unique password for each new account (saved in Account → Storage → Accounts). */
  generatePassword: boolean
  /** How long to wait for the verification email, in seconds. */
  codeWaitSec: number
}

/** "Create an account" settings sent by the UI. `password` empty = keep the saved one. */
export interface CreateAccountInput {
  enabled: boolean
  email: string
  password: string
  generatePassword: boolean
  codeWaitSec: number
}

/** Settings of the "Apply" step: applying by email when the job advert asks for it. */
export interface ApplySettings {
  /** Send the CV + an AI cover letter from the Email Connector mailbox when the advert says to apply by email. */
  emailApply: boolean
  /** SMTP server ('' = worked out from the Email Connector provider). */
  smtpHost: string
  smtpPort: number
}

/** What the app last did with an account on a website. */
export type SiteAccountStatus = 'created' | 'password_reset' | 'logged_in'

/** One website account created or used by "Create an account" (Account → Storage → Accounts). */
export interface SiteAccount {
  /** Website domain, e.g. careers.company.com (one entry per domain). */
  domain: string
  /** Page where the account step happened. */
  url: string
  email: string
  status: SiteAccountStatus
  /** Epoch ms when the app first created or accessed it. */
  createdAt: number
  /** Epoch ms of the last account step. */
  lastUsedAt: number
  /** A password is saved for this account (shown on request). */
  hasPassword: boolean
}

/** One website in the Database tab, with the links scraped from its career page. */
export interface DbEntry {
  id: string
  type: JobSource
  name: string
  /** Main domain, e.g. company.com */
  domain: string
  careersUrl: string
  /** Every link found on the career page at the last sync. */
  jobs: string[]
  /** Frozen entries are skipped by Sync (and by the search). */
  frozen: boolean
  addedAt: number
  lastSyncedAt: number | null
  /** Why the last scrape failed, if it did. */
  lastError?: string
}

export type DbEntryInput = Pick<DbEntry, 'type' | 'name' | 'domain' | 'careersUrl'>

export interface DbState {
  entries: DbEntry[]
  /** Ids of entries being scraped or waiting to be scraped. */
  syncing: string[]
  /** Ids of entries being scraped right now (the rest of `syncing` is queued). */
  active: string[]
}

