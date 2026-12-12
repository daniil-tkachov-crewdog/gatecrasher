// "Job verification" step settings (Admin → Workflow → Job verification settings): the keyword lists (matching is
// case-insensitive) and the AI call that checks the advert is for the job searched.
import type { AiPromptSettings } from './admin'

/** The keyword lists of the step. */
export interface VerifyWordLists {
  /** Texts of an Apply button or link. A button / link counts when its text contains one of them. */
  applyButtonWords: string[]
  /** Words in an application form's fields (labels, names, placeholders). A form counts when it has a file upload or 2+ of them. */
  applyFormWords: string[]
  /** Apply email: mailbox names (jobs@…) or words written next to the address. */
  applyEmailWords: string[]
  /** Words that tell the page is a job advert. With the job title and location of the run, 2+ of them make it an advert. */
  jobAdvertWords: string[]
}

export interface VerifyStepSettings extends VerifyWordLists {
  /** AI call: is the advert for the job searched? Placeholders: VERIFY_JOB_MATCH_PROMPT_PLACEHOLDERS. */
  match: AiPromptSettings
}

/** Answer forced to {"match": boolean, "reason": string}. */
export const VERIFY_JOB_MATCH_PROMPT_TEMPLATE = `Decide if this job advert is for the job the candidate is looking for.

The candidate is looking for:
- Job title: {JOB_TITLE}
- Location: {LOCATION}
- Seniority level: {SENIORITY}
- Job type: {JOB_TYPE}
- Business sector: {SECTOR}

The job advert:
- Address: {PAGE_URL}
- Title: {ADVERT_TITLE}
- Page text:
{PAGE}

Rules:
- "match" is true when the advert's role is the same job as the job title searched, even when it is worded differently:
  synonyms, spellings and forms count ("Frontend Engineer", "Front End Developer", "UI Engineer" all match "Front-end developer";
  "Software Engineer (React)" matches too when the work is front-end).
- A seniority word in the title (Junior, Senior, Lead, Head of, Principal) does not stop a match, unless the seniority level
  searched is set (not "any") and clearly differs.
- "match" is false when it is a different job (another discipline, e.g. "Backend Engineer", "Product Designer", "Data Scientist"
  for "Front-end developer"), or when the location is set (not "any") and the job is clearly elsewhere and not remote from there.
- A field set to "any" is not checked.
- When unsure, answer true.
- "reason": one short sentence why.
Answer only with JSON: {"match": true or false, "reason": "..."}`

/** Placeholders the job match prompt can use, and where each value comes from. */
export const VERIFY_JOB_MATCH_PROMPT_PLACEHOLDERS: { key: string; from: string }[] = [
  { key: '{JOB_TITLE}', from: 'Dashboard Job title(s)' },
  { key: '{LOCATION}', from: 'Dashboard Location' },
  { key: '{SENIORITY}', from: 'Dashboard Seniority level' },
  { key: '{JOB_TYPE}', from: 'Dashboard Job type' },
  { key: '{SECTOR}', from: 'Dashboard Business sector' },
  { key: '{PAGE_URL}', from: 'Address of the job advert' },
  { key: '{ADVERT_TITLE}', from: "The advert's own job title (Google job data, main heading or page title)" },
  { key: '{PAGE}', from: 'Text of the job advert page, up to 12000 characters' },
]

export const DEFAULT_APPLY_BUTTON_WORDS: string[] = [
  'apply', 'apply now', 'apply here', 'apply online', 'apply today', 'apply for this job', 'apply for this role',
  'apply for this position', 'apply for job', 'apply to job', 'apply to this job', 'easy apply', 'quick apply',
  'one-click apply', 'apply with linkedin', 'apply with cv', 'apply with resume', 'apply via email',
  'submit application', 'submit your application', 'submit cv', 'submit your cv', 'submit resume', 'submit your resume',
  'send application', 'send your application', 'send cv', 'send your cv', 'send resume', 'send your resume',
  'upload cv', 'upload your cv', 'upload resume', 'start application', 'start your application', 'begin application',
  'continue application', 'continue to application', 'go to application', 'application form', 'apply for position',
  "i'm interested", 'i am interested', 'express interest', 'register interest', 'register your interest',
  'join us', 'join our team', 'join the team', 'get started', 'apply externally', 'apply on company site',
  'bewerben', 'jetzt bewerben', 'postuler', 'candidater', 'candidatar', 'candidatarse', 'inscríbete', 'solliciteer',
  'candidati', 'aplicar', 'ansök', 'søg', 'hae',
]

export const DEFAULT_APPLY_FORM_WORDS: string[] = [
  'cv', 'resume', 'résumé', 'curriculum', 'cover letter', 'covering letter', 'motivation letter', 'portfolio',
  'upload', 'attach', 'first name', 'last name', 'full name', 'surname', 'phone', 'mobile', 'linkedin',
  'right to work', 'work permit', 'visa', 'sponsorship', 'notice period', 'salary expectation', 'expected salary',
  'availability', 'start date', 'how did you hear', 'years of experience',
]

export const DEFAULT_APPLY_EMAIL_WORDS: string[] = [
  'jobs', 'job', 'careers', 'career', 'recruitment', 'recruiting', 'recruit', 'hr', 'talent', 'people', 'hiring',
  'cv', 'apply', 'application', 'applications', 'vacancy', 'vacancies', 'work', 'join', 'resume', 'send your cv',
  'send your resume', 'email your cv', 'email your resume', 'cover letter', 'to apply', 'please send', 'forward your',
]

export const DEFAULT_JOB_ADVERT_WORDS: string[] = [
  'job description', 'job summary', 'about the role', 'about the job', 'about the position', 'the role', 'role overview',
  'position overview', 'responsibilities', 'key responsibilities', 'main duties', 'duties', 'what you will do',
  "what you'll do", 'your role', 'day to day', 'requirements', 'job requirements', 'qualifications', 'skills required',
  'essential skills', 'desirable', 'nice to have', 'must have', 'experience required', 'who you are', 'about you',
  "what we're looking for", 'what we are looking for', 'the ideal candidate', 'you will have', 'what we offer',
  'benefits', 'perks', 'compensation', 'salary', 'per annum', 'per hour', 'pay range', 'bonus', 'pension',
  'holiday', 'annual leave', 'job type', 'employment type', 'contract type', 'full-time', 'part-time', 'permanent',
  'temporary', 'fixed term', 'contract', 'hybrid', 'remote', 'on-site', 'working hours', 'location', 'start date',
  'closing date', 'application deadline', 'date posted', 'job id', 'job reference', 'reference number', 'req id',
  'equal opportunity', 'equal opportunities', 'reports to', 'department', 'seniority', 'how to apply',
]

export const defaultVerifySettings = (): VerifyStepSettings => ({
  applyButtonWords: [...DEFAULT_APPLY_BUTTON_WORDS],
  applyFormWords: [...DEFAULT_APPLY_FORM_WORDS],
  applyEmailWords: [...DEFAULT_APPLY_EMAIL_WORDS],
  jobAdvertWords: [...DEFAULT_JOB_ADVERT_WORDS],
  // The cheapest ChatGPT model, web search off: the AI only reads the advert.
  match: { prompt: VERIFY_JOB_MATCH_PROMPT_TEMPLATE, model: 'gpt-5-nano', webSearch: false },
})

/** Labels of the lists, in the order shown in the settings. */
export const VERIFY_WORD_LISTS: { key: keyof VerifyWordLists; label: string; hint: string }[] = [
  { key: 'applyButtonWords', label: 'Apply button texts', hint: 'A button or link counts as Apply when its text contains one of these.' },
  { key: 'applyFormWords', label: 'Apply form field words', hint: 'A form counts as an application form when it has a file upload or 2+ of these in its fields.' },
  { key: 'applyEmailWords', label: 'Apply email words', hint: 'An email address counts when its name starts with one of these (jobs@…) or one is written next to it.' },
  { key: 'jobAdvertWords', label: 'Job advert words', hint: 'The page is a job advert when it has Google job data, or 2+ of these together with the job title and location of the run.' },
]
