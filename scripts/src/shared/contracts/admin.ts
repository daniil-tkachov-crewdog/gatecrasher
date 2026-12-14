// Admin → Workflow step settings (public.admin_settings, one value per step). Only admins edit them; every user's run
// uses them. Types, default values and the placeholders each prompt can use. No runtime side effects.
import type { CandidateDataSettings, EntryDataSettings, FormFieldsSettings, JobType, Seniority } from './types'
import type { VerifyStepSettings } from './verify'
import type { ExtensionSettings } from './extension'

/** One AI call of a step: editable prompt, model ('' = the admin default model), web search (null = the admin default). */
export interface AiPromptSettings {
  prompt: string
  model: string
  webSearch: boolean | null
}

/** Admin → Settings: the default model and web search for every AI call (the key is the server's AI_API_KEY). */
export interface AdminAiSettings {
  model: string
  webSearch: boolean
}

/** A job board searched when "Where to look" is Job boards. */
export interface JobBoard {
  /** Stable id (for React keys and logs). */
  id: string
  name: string
  /** Search results URL. {JOB_TITLE}, {LOCATION}, {JOB_TYPE}, {SENIORITY}, {SECTOR} are filled in (URL-encoded, "any" → empty). */
  searchUrl: string
  enabled: boolean
  /** Apply on the board itself when it has its own apply form; otherwise (or when off) follow the advert to the employer site. */
  applyOnBoard: boolean
  /** The board shows results only to logged-in users: the run asks the user to log in in the Browser tab first. */
  needsLogin: boolean
  /** Most result pages read ("Next" / "Load more"). */
  maxPages: number
}

/** 2.1.1 Web search. */
export interface WebSearchStepSettings {
  /** AI prompt that finds the companies and their websites. {X} placeholders come from the entry data. */
  companiesPrompt: string
  /** AI prompt that finds the recruitment agencies ("Where to look" = Recruitment agencies). */
  agenciesPrompt: string
  /** OpenAI model for this call; '' = the admin default model. */
  model: string
  /** Lets the AI use web search for this call. */
  webSearch: boolean
  /**
   * Website search: the AI reads each page the browser opens (clean text, links and buttons numbered) and picks what to
   * click next, from the company's home page to its job adverts. Placeholders: WEBSITE_NAVIGATE_PROMPT_PLACEHOLDERS.
   */
  navigate: AiPromptSettings
  /** Most pages the AI may open (or buttons it may click) on one company's website. */
  maxSteps: number
  /** Most characters of one page sent to the AI (about 4 characters per token); a longer page is cut. */
  maxPageChars: number
  /** Use the website's own job search field (job title, and location if it has a location field). */
  useSearchField: boolean
  /** A text field is a job search field when its placeholder / label / name contains one of these words. */
  searchFieldWords: string[]
  /** A text field is a location field when its placeholder / label / name contains one of these words. */
  locationFieldWords: string[]
  /** Noise: a link whose address contains any of these words is shown to the AI as plain text, not clickable. */
  removalWords: string[]
  /** Boards searched when "Where to look" is Job boards. */
  boards: JobBoard[]
}

/** 2.2.1 Database search. */
export interface DbSearchStepSettings {
  /** Skip Database entries not synced for more than this many days (0 = use every entry). */
  maxAgeDays: number
  /** Most stored links used per entry (0 = all). */
  maxLinksPerEntry: number
  /** Pages downloaded at the same time by the filter. */
  concurrency: number
  /** Seconds to wait for each page. */
  timeoutSec: number
}

export type DbFilterCriterion = 'jobTitle' | 'location' | 'seniority' | 'jobTypes' | 'sector'

/** 2.2.2 Filter out unsuitable jobs (script only). */
export interface DbFilterStepSettings {
  /** Which Dashboard criteria a page must match (a criterion the user left empty is skipped). */
  match: Record<DbFilterCriterion, boolean>
  /** Words that name each seniority level in a job title. */
  seniorityWords: Record<Seniority, string[]>
  /** Words that name each job type in the advert text. */
  jobTypeWords: Record<JobType, string[]>
}

/** 3 CV generation. */
export interface CvStepSettings {
  /** CV tab fields sent to the AI. */
  candidateFields: CandidateDataSettings
  /** "Customise the CV" prompt. */
  customise: AiPromptSettings
  /** Add a unique ID to the PDF file name: "Fullname-ID.pdf". */
  idGeneration: boolean
}

/** 4 Create an account. */
export interface AccountStepSettings {
  /** Create accounts when a website puts a sign-up wall in front of the application. */
  enabled: boolean
  /** How long to wait for the verification email, in seconds. */
  codeWaitSec: number
  /** Added to the form prompt while an account step runs. {EMAIL}, {PASSWORD}. */
  accountNote: string
  /** Reads the verification email. {SITE}, {EXPECTED}, {EMAILS}. */
  verifyEmail: AiPromptSettings
}

/** 5 Fill the application form. */
export interface FormStepSettings {
  /** Personal Information fields sent to the AI. */
  formFields: FormFieldsSettings
  /** The page-by-page form prompt. */
  fill: AiPromptSettings
  /** App rules added to every form prompt. */
  systemNote: string
  /** Added when the app is stuck on a page. {PROBLEMS}, {FULL_PAGE}, {JOB_DESCRIPTION}. */
  deepReadNote: string
  /** Added when the advert was found on a job board. {BOARD}, {APPLY_RULE}. */
  boardNote: string
  /** Most pages one application may go through. */
  maxPages: number
}

/** 6 Apply. */
export interface ApplyStepSettings {
  /** Send the CV + an AI cover letter from the user's mailbox when the advert says to apply by email. */
  emailApply: boolean
  /** The cover letter email prompt. */
  coverLetter: AiPromptSettings
}

/** Every admin settings value, by key in public.admin_settings ("step:<key>:settings"). */
export interface AdminSettings {
  ai: AdminAiSettings
  entry: EntryDataSettings
  webSearch: WebSearchStepSettings
  verify: VerifyStepSettings
  dbSearch: DbSearchStepSettings
  dbFilter: DbFilterStepSettings
  cv: CvStepSettings
  account: AccountStepSettings
  form: FormStepSettings
  apply: ApplyStepSettings
  /** Admin → Extension (the Chrome extension's autofill). */
  extension: ExtensionSettings
}

export type AdminStep = keyof AdminSettings

export const ADMIN_STEPS: readonly AdminStep[] = ['ai', 'entry', 'webSearch', 'verify', 'dbSearch', 'dbFilter', 'cv', 'account', 'form', 'apply', 'extension']

/** Job boards offered out of the box. The admin can edit, turn off or add more. */
export const DEFAULT_JOB_BOARDS: JobBoard[] = [
  { id: 'indeed', name: 'Indeed', searchUrl: 'https://www.indeed.com/jobs?q={JOB_TITLE}&l={LOCATION}', enabled: true, applyOnBoard: true, needsLogin: false, maxPages: 5 },
  { id: 'reed', name: 'Reed', searchUrl: 'https://www.reed.co.uk/jobs?keywords={JOB_TITLE}&location={LOCATION}', enabled: true, applyOnBoard: true, needsLogin: false, maxPages: 5 },
  { id: 'cv-library', name: 'CV-Library', searchUrl: 'https://www.cv-library.co.uk/search-jobs?q={JOB_TITLE}&geo={LOCATION}', enabled: true, applyOnBoard: true, needsLogin: false, maxPages: 5 },
  { id: 'linkedin', name: 'LinkedIn', searchUrl: 'https://www.linkedin.com/jobs/search/?keywords={JOB_TITLE}&location={LOCATION}', enabled: false, applyOnBoard: false, needsLogin: true, maxPages: 5 },
]

export const DEFAULT_SENIORITY_WORDS: Record<Seniority, string[]> = {
  trainee: ['trainee', 'intern', 'internship', 'apprentice', 'apprenticeship', 'graduate'],
  entry: ['entry level', 'graduate', 'trainee'],
  junior: ['junior', 'jr'],
  mid: ['mid level', 'midlevel', 'intermediate'],
  senior: ['senior', 'sr'],
  lead: ['lead', 'principal', 'head of', 'manager'],
}

export const DEFAULT_JOB_TYPE_WORDS: Record<JobType, string[]> = {
  'full-time': ['full time', 'fulltime', 'permanent'],
  'part-time': ['part time', 'parttime'],
  contract: ['contract', 'contractor', 'fixed term', 'temporary'],
  remote: ['remote', 'work from home', 'wfh'],
  'on-site': ['on site', 'onsite', 'in office'],
  hybrid: ['hybrid'],
}

/** Job types that exclude each other (a page naming another type of the same group is dropped). */
export const JOB_TYPE_GROUPS: JobType[][] = [
  ['full-time', 'part-time', 'contract'],
  ['remote', 'on-site', 'hybrid'],
]

export const DB_FILTER_CRITERIA: { value: DbFilterCriterion; label: string; hint: string }[] = [
  { value: 'jobTitle', label: 'Job title', hint: 'The page heading must contain the job title of the run.' },
  { value: 'location', label: 'Location', hint: 'The page must name the location (its first part, e.g. "London").' },
  { value: 'seniority', label: 'Seniority level', hint: 'A page whose title names another seniority level is dropped.' },
  { value: 'jobTypes', label: 'Job type', hint: 'A page naming another job type of the same group is dropped.' },
  { value: 'sector', label: 'Business sector', hint: 'The page text must contain the business sector.' },
]

/** Placeholders each admin prompt can use, and where each value comes from. */
export const PROMPT_PLACEHOLDERS: Record<string, { key: string; from: string }[]> = {
  boardUrl: [
    { key: '{JOB_TITLE}', from: 'Dashboard job title of this run' },
    { key: '{LOCATION}', from: 'Dashboard Location' },
    { key: '{JOB_TYPE}', from: 'Dashboard Job type' },
    { key: '{SENIORITY}', from: 'Dashboard Seniority level' },
    { key: '{SECTOR}', from: 'Dashboard Business sector' },
  ],
  customise: [
    { key: '{JOB_DESCRIPTION}', from: 'Text of the job advert page' },
    { key: '{CANDIDATE_DATA}', from: 'Text of the CV uploaded in the CV tab' },
    { key: '{TODAY}', from: "Today's date" },
  ],
  accountNote: [
    { key: '{EMAIL}', from: "User's account email (Settings → Applications) or their Email Connector address" },
    { key: '{PASSWORD}', from: 'A placeholder the app replaces with the real password (the AI never sees it)' },
  ],
  verifyEmail: [
    { key: '{SITE}', from: 'URL of the page waiting for the email' },
    { key: '{EXPECTED}', from: 'What the page said the email contains' },
    { key: '{EMAILS}', from: 'The new emails in the mailbox (index, from, subject, received, text)' },
  ],
  fill: [
    { key: '{JOB_URL}', from: 'Job advert URL' },
    { key: '{TODAY}', from: "Today's date" },
    { key: '{CANDIDATE_DATA}', from: 'Text of the CV uploaded in the CV tab' },
    { key: '{PERSONAL_INFO}', from: 'Personal Information fields ticked above, as JSON' },
    { key: '{CV_FILE}', from: 'File name of the CV (customised or the uploaded one)' },
    { key: '{HISTORY}', from: 'What the app did on earlier pages' },
    { key: '{PAGE}', from: 'Text of the current page' },
    { key: '{FIELDS}', from: 'Form fields of the current page, with ids' },
  ],
  deepReadNote: [
    { key: '{PROBLEMS}', from: 'Earlier failed tries on this page' },
    { key: '{FULL_PAGE}', from: 'Whole text of the page (every frame)' },
    { key: '{JOB_DESCRIPTION}', from: 'Text of the job advert' },
  ],
  boardNote: [
    { key: '{BOARD}', from: 'Name of the job board the advert came from' },
    { key: '{APPLY_RULE}', from: 'Apply on the board, or go to the employer site (job board "Apply on board" tick)' },
  ],
  coverLetter: [
    { key: '{JOB_URL}', from: 'Job advert URL' },
    { key: '{COMPANY}', from: 'Company name' },
    { key: '{JOB_TITLE}', from: 'Job title from the advert' },
    { key: '{TO}', from: 'Email address from the advert' },
    { key: '{TODAY}', from: "Today's date" },
    { key: '{JOB_DESCRIPTION}', from: 'Text of the job advert' },
    { key: '{CANDIDATE_DATA}', from: 'Text of the CV uploaded in the CV tab' },
    { key: '{CV_FILE}', from: 'File name of the attached CV' },
  ],
}
