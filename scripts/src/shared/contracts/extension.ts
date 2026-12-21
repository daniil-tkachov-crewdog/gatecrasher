// Gatecrasher Chrome extension: the user's saved answers (Extension tab), the admin settings (Admin → Extension) and the
// profile keys the extension's script fills without AI. No runtime side effects.
import type { AiPromptSettings } from './admin'

/** Extension tab: answers to the questions application forms ask most. '' = not answered. */
export interface ExtensionAnswers {
  firstName: string
  lastName: string
  email: string
  phone: string
  /** Country calling code for phone pickers, e.g. "+44". */
  phoneCountryCode: string
  address: string
  city: string
  postcode: string
  /** County / state / region. */
  county: string
  country: string
  linkedin: string
  website: string
  github: string
  currentTitle: string
  currentCompany: string
  workAuthorisation: string
  sponsorship: string
  noticePeriod: string
  salaryExpectation: string
  startDate: string
  relocate: string
  fullTime: string
  weekends: string
  criminalConvictions: string
  employeeReferral: string
  hearAboutUs: string
  drivingLicence: string
  securityClearance: string
  dateOfBirth: string
  inEducation: string
  residency3Years: string
  /** Tick "contact me about future jobs / by SMS / by WhatsApp" boxes. */
  contactConsent: string
  /** Tick "I have read the privacy policy / agree to the terms" boxes. */
  privacyConsent: string
  /** Questions the user answered once ("How did you hear about us?" → "LinkedIn"). */
  custom: { question: string; answer: string }[]
}

export type ExtensionAnswerKey = Exclude<keyof ExtensionAnswers, 'custom'>

/** The Extension tab questionnaire, in display order. */
export const EXTENSION_ANSWER_FIELDS: { key: ExtensionAnswerKey; label: string; placeholder?: string }[] = [
  { key: 'firstName', label: 'First name' },
  { key: 'lastName', label: 'Last name' },
  { key: 'email', label: 'Email', placeholder: 'Leave empty to use the one on your CV' },
  { key: 'phone', label: 'Phone number', placeholder: 'e.g. 07700 900123' },
  { key: 'phoneCountryCode', label: 'Phone country code', placeholder: 'e.g. +44' },
  { key: 'address', label: 'Street address' },
  { key: 'city', label: 'City' },
  { key: 'postcode', label: 'Postcode / ZIP' },
  { key: 'county', label: 'County / state', placeholder: 'e.g. Greater London' },
  { key: 'country', label: 'Country' },
  { key: 'linkedin', label: 'LinkedIn profile', placeholder: 'https://www.linkedin.com/in/your-name' },
  { key: 'website', label: 'Website / portfolio' },
  { key: 'github', label: 'GitHub' },
  { key: 'currentTitle', label: 'Current job title' },
  { key: 'currentCompany', label: 'Current company' },
  { key: 'workAuthorisation', label: 'Are you authorised to work in the country of the job?', placeholder: 'Yes / No' },
  { key: 'sponsorship', label: 'Will you need visa sponsorship?', placeholder: 'Yes / No' },
  { key: 'noticePeriod', label: 'Notice period', placeholder: 'e.g. 1 month' },
  { key: 'salaryExpectation', label: 'Salary expectation', placeholder: 'e.g. £45,000' },
  { key: 'startDate', label: 'Earliest start date', placeholder: 'e.g. Immediately' },
  { key: 'relocate', label: 'Willing to relocate?', placeholder: 'Yes / No' },
  { key: 'fullTime', label: 'Available to work full time (40 hours per week)?', placeholder: 'Yes / No' },
  { key: 'weekends', label: 'Able to work weekends?', placeholder: 'Yes / No' },
  { key: 'criminalConvictions', label: 'Any unspent criminal convictions?', placeholder: 'Yes / No' },
  { key: 'employeeReferral', label: 'Did a current employee recommend you?', placeholder: 'No / their name' },
  { key: 'hearAboutUs', label: 'How did you hear about the job?', placeholder: 'e.g. LinkedIn' },
  { key: 'drivingLicence', label: 'Do you have a driving licence and a car?', placeholder: 'Yes / No' },
  { key: 'securityClearance', label: 'Security clearance you hold', placeholder: 'e.g. None / SC / DV' },
  { key: 'dateOfBirth', label: 'Date of birth', placeholder: 'YYYY-MM-DD, e.g. 1998-04-21' },
  { key: 'inEducation', label: 'Are you still in education?', placeholder: 'Yes / No' },
  { key: 'residency3Years', label: 'Lived in the UK / EU / EEA for the last 3 years?', placeholder: 'Yes / No' },
  { key: 'contactConsent', label: 'Tick “contact me about future jobs / by SMS / WhatsApp” boxes?', placeholder: 'Yes / No' },
  { key: 'privacyConsent', label: 'Tick “I have read the privacy policy / agree to the terms” boxes?', placeholder: 'Yes / No' },
]

/**
 * Everything the script can fill without AI: the Extension tab answers, the Personal Information answers (gender,
 * ethnicity…) and a few derived values (full name, location).
 */
export type ProfileKey =
  | ExtensionAnswerKey
  | 'fullName'
  | 'location'
  | 'gender'
  | 'genderSameAsBirth'
  | 'pronouns'
  | 'sexuality'
  | 'nationality'
  | 'ethnicity'
  | 'age'
  | 'religion'
  | 'maritalStatus'
  | 'disability'
  | 'veteranStatus'
  | 'caringResponsibilities'
  | 'socioEconomicBackground'

/** Admin → Extension. */
export interface ExtensionSettings {
  /** Off = the extension does nothing (it tells the user the extension is switched off). */
  enabled: boolean
  /** Show the floating "Autofill" button on pages that look like an application form (the user can turn it off). */
  autoDetect: boolean
  /** A page is an application form when its detection score reaches this (see detectScore). */
  detectThreshold: number
  /** Words in the page address or a button that point to an application form. */
  applyWords: string[]
  /** Label words for each profile key (the script's dictionary). The longest matching phrase wins. */
  synonyms: Record<ProfileKey, string[]>
  /** A field whose label has one of these words and no saved answer is left for the user: never sent to the AI. */
  sensitiveWords: string[]
  /** AI call for the fields the script could not fill. */
  answer: AiPromptSettings
  /** Tokens charged each time the AI fills fields on a page (0 = free). */
  tokensPerAiFill: number
  /** Applications a Free-plan user may submit with the extension each calendar month (Pro = unlimited). */
  freeMonthlySubmits: number
}

/** Placeholders of the extension's AI prompt. */
export const EXTENSION_PROMPT_PLACEHOLDERS = ['{CANDIDATE}', '{CV}', '{PAGE}', '{FIELDS}'] as const

export const EXTENSION_ANSWER_PROMPT_TEMPLATE = `You help a candidate fill in an online job application form. A script already filled the fields it could; answer the remaining fields below.

Candidate's saved answers:
{CANDIDATE}

Candidate's CV:
{CV}

The application page (job advert and form text):
{PAGE}

Fields to answer (JSON; "options" lists the only allowed values for choice fields):
{FIELDS}

Rules:
- Answer only from the CV, the saved answers and the job advert. Never invent personal facts (phone numbers, addresses, dates of birth, ID numbers, salary, visa or legal status, criminal record, health, diversity data).
- When a field needs a personal fact you do not have (an ID number, a date, an address…), set "askUser" to a short reason and leave "value" empty. Open questions are never such a field.
- Open / free-text questions (motivation, "describe your experience of…", "give an example of…", competency questions): ALWAYS write the answer yourself, never set "askUser" for them. Use the CV and the job advert; when the CV has no fitting example, write a realistic one that fits the candidate's background. First person, plain professional English, tailored to the job advert, within any word limit the question gives (else under 150 words).
- For choice fields, "value" must be exactly one of the options.
- For yes/no questions about skills or experience, answer from the CV.
- "How did you hear about us?" (or similar) with no saved answer: pick a random option from the ones offered (a text field: write a plausible source); never ask the user.
- "Have you worked at / been employed by this company before?" (or similar): answer from the CV ("No" when the company is not in it); never ask the user.
- Return one answer for every field id.`

/** Default label words per profile key. Lowercase; the longest phrase found in a label wins. */
export const DEFAULT_EXTENSION_SYNONYMS: Record<ProfileKey, string[]> = {
  firstName: ['first name', 'given name', 'forename', 'firstname', 'fname'],
  lastName: ['last name', 'surname', 'family name', 'lastname', 'lname'],
  fullName: ['full name', 'your name', 'name', 'legal name', 'candidate name'],
  email: ['email', 'e-mail', 'email address'],
  phone: ['phone', 'mobile', 'telephone', 'phone number', 'mobile number', 'contact number', 'tel'],
  phoneCountryCode: ['country code', 'dialling code', 'dial code', 'phone country'],
  address: ['address', 'street', 'address line 1', 'street address'],
  city: ['city', 'town', 'town / city'],
  postcode: ['postcode', 'post code', 'zip', 'zip code', 'postal code'],
  country: ['country', 'country of residence'],
  county: ['county', 'state', 'region', 'province', 'state province', 'county state'],
  location: ['location', 'current location', 'where are you based', 'based in'],
  linkedin: ['linkedin', 'linkedin profile', 'linkedin url'],
  website: ['website', 'portfolio', 'personal website', 'portfolio url', 'other website'],
  github: ['github', 'github profile', 'github url'],
  currentTitle: ['current title', 'current job title', 'current role', 'job title', 'current position'],
  currentCompany: ['current company', 'current employer', 'company name', 'employer', 'current organisation', 'current organization'],
  workAuthorisation: ['authorised to work', 'authorized to work', 'right to work', 'eligible to work', 'legally authorized', 'legally authorised', 'work authorisation', 'work authorization'],
  sponsorship: ['sponsorship', 'visa sponsorship', 'require sponsorship', 'need sponsorship', 'sponsor'],
  noticePeriod: ['notice period', 'how much notice'],
  salaryExpectation: ['salary', 'salary expectation', 'expected salary', 'desired salary', 'compensation', 'pay expectation'],
  startDate: ['start date', 'earliest start', 'available to start', 'availability', 'when can you start', 'ready to start', 'when could you start', 'when are you able to start'],
  relocate: ['relocate', 'relocation', 'willing to relocate'],
  fullTime: ['full time', 'work full time', '40 hours', 'hours per week', 'full time hours'],
  weekends: ['weekend', 'work weekends', 'work on weekends', 'weekend work'],
  criminalConvictions: ['criminal conviction', 'unspent criminal', 'unspent conviction', 'criminal record', 'been convicted', 'criminal offence', 'criminal offense'],
  hearAboutUs: ['hear about', 'how did you hear', 'where did you hear', 'how did you find', 'where did you find', 'find out about', 'source', 'referral source', 'how did you learn'],
  drivingLicence: ['driving licence', 'driving license', 'drivers licence', 'drivers license', 'driver s license', 'driver s licence', 'full licence', 'own car', 'access to a car', 'own transport', 'access to a vehicle'],
  dateOfBirth: ['date of birth', 'birth date', 'dob', 'birthday', 'birthdate'],
  inEducation: ['still in education', 'currently in education', 'in full time education', 'currently studying', 'are you a student', 'still at school', 'still studying'],
  residency3Years: ['lived in the uk', 'resided in the uk', 'living in the uk for', 'lived in the eu', 'eu eea', 'years prior to the start', 'ordinarily resident', 'residency requirement'],
  contactConsent: ['contact me about future', 'future job opportunities', 'keep my details', 'via sms', 'via whatsapp', 'by sms', 'by whatsapp', 'career updates', 'recruiting related communication', 'marketing communications', 'talent pool', 'job alerts'],
  privacyConsent: ['privacy policy', 'privacy notice', 'read the privacy', 'terms and conditions', 'terms of use', 'data protection', 'gdpr', 'processing of my personal data', 'process my data'],
  securityClearance: ['security clearance', 'clearance', 'level of clearance', 'clearance level', 'vetting', 'sc cleared', 'dv cleared'],
  employeeReferral: ['current employee recommend', 'employee recommend', 'employee referral', 'referred by', 'recommended by', 'recommend you for this job'],
  gender: ['gender', 'sex', 'your gender', 'identify your gender', 'gender identity', 'what is your gender', 'what is your sex'],
  genderSameAsBirth: ['same as assigned at birth', 'same as the sex you were assigned', 'transgender', 'as transgender', 'are you transgender', 'trans history', 'as trans'],
  pronouns: ['pronouns', 'pronoun'],
  sexuality: ['sexual orientation', 'sexuality'],
  nationality: ['nationality', 'citizenship'],
  ethnicity: ['ethnicity', 'ethnic group', 'race', 'ethnic background', 'ethnic origin'],
  age: ['age', 'age range', 'age group', 'your age', 'age band', 'how old are you'],
  religion: ['religion', 'belief', 'religion or belief', 'your religion', 'religious belief', 'faith'],
  maritalStatus: ['marital status', 'marital'],
  disability: ['disability', 'disabled', 'long-term condition', 'impairment', 'a disability', 'have a disability', 'consider yourself disabled', 'equality act 2010', 'long term health condition'],
  veteranStatus: ['veteran', 'veteran status', 'protected veteran', 'armed forces'],
  caringResponsibilities: ['caring responsibilities', 'carer', 'caring'],
  socioEconomicBackground: ['socio-economic', 'socioeconomic', 'type of school', 'parents went to university', 'free school meals', 'household earner', 'main household earner', 'aged 14', 'parents occupation', 'parent s occupation'],
}

/** Labels with these words and no saved answer go to the user, never to the AI. */
export const DEFAULT_EXTENSION_SENSITIVE_WORDS = [
  'gender', 'pronoun', 'sexual', 'sexuality', 'sexual orientation', 'ethnic', 'ethnicity', 'race', 'religion', 'religious', 'belief',
  'disability', 'disabled', 'veteran', 'marital', 'date of birth', 'birth', 'age', 'salary', 'compensation', 'visa', 'sponsorship',
  'authorised to work', 'authorized to work', 'right to work', 'criminal', 'conviction', 'convicted', 'national insurance',
  'social security', 'passport', 'health', 'medical', 'pregnancy', 'pregnant', 'signature', 'consent', 'i agree', 'declaration',
  'password', 'household earner', 'transgender', 'socio economic', 'socioeconomic', 'free school meals',
]

export const DEFAULT_EXTENSION_APPLY_WORDS = ['apply', 'application', 'careers', 'career', 'jobs', 'job', 'vacancy', 'vacancies', 'submit', 'recruit']
