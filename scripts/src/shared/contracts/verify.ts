// "Job verification" step keyword lists (Admin → Workflow → Job verification settings). Matching is case-insensitive.

export interface VerifyStepSettings {
  /** Texts of an Apply button or link. A button / link counts when its text contains one of them. */
  applyButtonWords: string[]
  /** Words in an application form's fields (labels, names, placeholders). A form counts when it has a file upload or 2+ of them. */
  applyFormWords: string[]
  /** Apply email: mailbox names (jobs@…) or words written next to the address. */
  applyEmailWords: string[]
  /** Words that tell the page is a job advert. With the job title and location of the run, 2+ of them make it an advert. */
  jobAdvertWords: string[]
}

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
})

/** Labels of the lists, in the order shown in the settings. */
export const VERIFY_WORD_LISTS: { key: keyof VerifyStepSettings; label: string; hint: string }[] = [
  { key: 'applyButtonWords', label: 'Apply button texts', hint: 'A button or link counts as Apply when its text contains one of these.' },
  { key: 'applyFormWords', label: 'Apply form field words', hint: 'A form counts as an application form when it has a file upload or 2+ of these in its fields.' },
  { key: 'applyEmailWords', label: 'Apply email words', hint: 'An email address counts when its name starts with one of these (jobs@…) or one is written next to it.' },
  { key: 'jobAdvertWords', label: 'Job advert words', hint: 'The page is a job advert when it has Google job data, or 2+ of these together with the job title and location of the run.' },
]
