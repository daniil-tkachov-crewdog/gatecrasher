// Default AI prompts for workflow steps. {X} placeholders are filled in by the app. Admins edit them in Admin → Workflow.
/** Admin → Workflow → Web search: finds the companies and their websites. Answer forced to {"companies": [{name, domain}]}. */
export const WEB_SEARCH_COMPANIES_PROMPT_TEMPLATE = `Use Google Search to find up to {COMPANY_COUNT} real companies that are hiring right now for this job:
- Job title: {JOB_TITLE}
- Location: {LOCATION}
- Seniority level: {SENIORITY}
- Job type: {JOB_TYPE}
- Business sector: {SECTOR}
How to search:
- Search Google for current openings for this job title (or a very close title) in this location, for example:
  "{JOB_TITLE}" jobs {LOCATION}, "{JOB_TITLE}" careers {LOCATION}, "{JOB_TITLE}" "we are hiring" {LOCATION}.
- For each opening you find, take the company that employs the person (the hiring company itself).
- Keep a company only when Google shows it has an opening for this job now (posted in the last 30 days, still open),
  ideally on the company's own careers page.
- Any size of company counts. Never add a company just because it is well known or big; add it only when it has
  this opening now.
Rules:
- Up to {COMPANY_COUNT} companies, no duplicates. Fewer is better than guessing.
- Only direct employers. No recruitment or staffing agencies, no job boards, no "Confidential" or unnamed companies.
- "domain" is the company's own real website domain only (plain ASCII, no https://, no path, e.g. company.com).
Return only JSON, no other text, no citations:
{"companies": [{"name": "Company", "domain": "company.com"}]}`

/**
 * Admin → Workflow → Web search: website search. Sent once per page the browser opens on a company's website. The answer
 * is forced to {"pageIsAdvert", "adverts", "next", "done", "note"}.
 */
export const WEBSITE_NAVIGATE_PROMPT_TEMPLATE = `You are browsing the website of {COMPANY} to find its job adverts for this job:
- Job title: {JOB_TITLE}
- Location: {LOCATION}
- Seniority level: {SENIORITY}
- Job type: {JOB_TYPE}
- Business sector: {SECTOR}

Pages already opened on this website:
{VISITED}

The page open now: {PAGE_URL}
Its title: {PAGE_TITLE}
The page as text. Headings start with #. Every link and button is [number] text → address (buttons have no address).
"(already opened)" marks pages opened before. Text without a number cannot be clicked.
---
{PAGE}
---

Goal: reach the company's own job advert pages that match the job, the fastest way. Usually: home page → careers / jobs / "Join us" / "Work with us" → open roles / vacancies (or the company's page on a job platform such as Greenhouse, Lever, Workday) → the job advert. A link's address may tell nothing (an ID number): judge it by its text and by the headings and text around it. Buttons such as "Load more", "Show all jobs", "Next", filters and tabs can be clicked too.
Answer:
- "pageIsAdvert": true only if this page itself is one job advert matching the job title (similar titles count).
- "adverts": numbers of links that open individual job adverts matching the job title (similar titles count). Not lists or categories.
- "next": numbers of up to 5 links or buttons to click next, best first, most likely to lead to matching job adverts. Not pages already opened.
- "done": true when there is nothing better left to click (every matching advert found, or the company has no matching jobs).
- "note": one short sentence: what this page is and why you chose these.
Use only numbers shown on this page.`

/** Placeholders of the website search prompt. */
export const WEBSITE_NAVIGATE_PROMPT_PLACEHOLDERS: { key: string; from: string }[] = [
  { key: '{JOB_TITLE}', from: 'Dashboard job title of this run' },
  { key: '{LOCATION}', from: 'Dashboard Location' },
  { key: '{SENIORITY}', from: 'Dashboard Seniority level' },
  { key: '{JOB_TYPE}', from: 'Dashboard Job type' },
  { key: '{SECTOR}', from: 'Dashboard Business sector' },
  { key: '{COMPANY}', from: 'Company (or agency) name' },
  { key: '{VISITED}', from: 'Pages already opened on this website' },
  { key: '{PAGE_URL}', from: 'Address of the page open in the browser' },
  { key: '{PAGE_TITLE}', from: 'Title of that page' },
  { key: '{PAGE}', from: 'The whole page as clean text (no code or markup), links and buttons numbered; up to the Settings size' },
]

/** Words that mark a job search field (its placeholder, label, name, id or aria-label). */
export const DEFAULT_SEARCH_FIELD_WORDS = ['job', 'jobs', 'role', 'roles', 'position', 'vacancy', 'vacancies', 'career', 'careers', 'keyword', 'keywords', 'title', 'opening', 'openings', 'opportunit']

/** Words that mark the location field of a job search form. */
export const DEFAULT_LOCATION_FIELD_WORDS = ['location', 'where', 'city', 'town', 'postcode', 'zip', 'country', 'region', 'office']

export type AiProvider = 'openai' | 'gemini'

/** Which company runs a model: names starting with "gemini" are Google's (GEMINI_API_KEY), everything else OpenAI's. */
export function providerOf(model: string): AiProvider {
  return /^(models\/)?gemini/i.test(model.trim()) ? 'gemini' : 'openai'
}

/** Gemini models offered before the Gemini key is checked ("-latest" = Google's newest of that kind). */
export const GEMINI_MODELS: string[] = ['gemini-pro-latest', 'gemini-flash-latest', 'gemini-flash-lite-latest']

/** Model picked when the admin switches an AI call to each company. */
export const PROVIDER_DEFAULT_MODEL: Record<AiProvider, string> = { openai: 'gpt-5-mini', gemini: 'gemini-pro-latest' }

/** Models offered in Admin → Workflow → Web search (OpenAI, support web search + JSON output). */
export const WEB_SEARCH_MODELS: string[] = ['gpt-5', 'gpt-5-mini', 'gpt-5-nano', 'gpt-4.1', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4o-mini', 'o3', 'o4-mini']

/** Website scan: links whose path contains any of these words are removed (legal, log-in, account pages). */
export const DEFAULT_LINK_REMOVAL_WORDS: string[] = [
  'terms', 'privacy', 'cookie', 'legal', 'gdpr', 'ccpa', 'disclaimer', 'imprint', 'impressum', 'accessibility',
  'modern-slavery', 'copyright', 'trademark', 'data-protection', 'acceptable-use', 'code-of-conduct', 'whistleblow', 'policy', 'policies',
  'login', 'log-in', 'signin', 'sign-in', 'logout', 'register', 'signup', 'sign-up', 'account', 'cart', 'checkout', 'basket',
  'wp-admin', 'wp-json', 'feed', 'cdn-cgi',
]

/** Placeholders the web search companies prompt can use, and where each value comes from. */
export const WEB_SEARCH_PROMPT_PLACEHOLDERS: { key: string; from: string }[] = [
  { key: '{JOB_TITLE}', from: 'Dashboard job title of this run (each queued job title is its own run)' },
  { key: '{LOCATION}', from: 'Dashboard Location' },
  { key: '{SENIORITY}', from: 'Dashboard Seniority level' },
  { key: '{JOB_TYPE}', from: 'Dashboard Job type' },
  { key: '{SECTOR}', from: 'Dashboard Business sector' },
  { key: '{COMPANY_COUNT}', from: 'Dashboard number of companies to find' },
]

/**
 * "Identify job sources" when the Dashboard "Company name" field has companies: find those companies' own websites
 * instead of picking random companies. {COMPANIES} — the names, comma-separated.
 */
export const GIVEN_COMPANIES_PROMPT_TEMPLATE = `Find the official websites of these companies: {COMPANIES}.
Location (to tell apart companies with the same name): {LOCATION}. Business sector: {SECTOR}.
For each company give its main website domain and the direct URL of its careers/jobs page.
Rules:
- Only these companies, one entry each, using the name as given. Skip a company only if you cannot find its website.
- "domain" is the company's own real website domain (plain ASCII, e.g. company.com).
- "careersUrl" must be on the company's own domain only (e.g. company.com/careers or careers.company.com).
  Never use any other website or search result URLs.
  If you cannot find the company's own careers page, use "".
Return only JSON, no other text, no citations:
{"companies": [{"name": "Company", "domain": "company.com", "careersUrl": "https://company.com/careers"}]}`

/** "Identify recruitment agencies" (Where to look = Recruitment agencies). Same JSON shape as the companies prompt. */
export const AGENCY_SOURCES_PROMPT_TEMPLATE = `List {COMPANY_COUNT} real recruitment / staffing agencies in {LOCATION} that recruit "{JOB_TITLE}" for {SENIORITY} level, {JOB_TYPE} roles.
Business sector they recruit for: {SECTOR}.
Prefer agencies that advertise vacancies for this kind of role on their own website now.
For each agency give its main website domain and the direct URL of its own jobs / vacancies page.
Rules:
- Only recruitment or staffing agencies. No direct employers.
- No job boards, job aggregators, LinkedIn or other social or job-listing sites — only agencies' own websites.
- No "Confidential" or unnamed agencies.
- "domain" is the agency's own real website domain (plain ASCII, e.g. agency.com).
- "careersUrl" must be on the agency's own domain only (e.g. agency.com/jobs or jobs.agency.com).
  Never use any other website or search result URLs.
  If you cannot find the agency's own jobs page, use "".
- No duplicate agencies.
Return only JSON, no other text, no citations:
{"companies": [{"name": "Agency", "domain": "agency.com", "careersUrl": "https://agency.com/jobs"}]}`

/**
 * "Identify recruitment agencies" when the Dashboard "Agency name" field has agencies: find those agencies' own websites.
 * {COMPANIES} — the names, comma-separated.
 */
export const GIVEN_AGENCIES_PROMPT_TEMPLATE = `Find the official websites of these recruitment / staffing agencies: {COMPANIES}.
Location (to tell apart agencies with the same name): {LOCATION}. Business sector: {SECTOR}.
For each agency give its main website domain and the direct URL of its own jobs / vacancies page.
Rules:
- Only these agencies, one entry each, using the name as given. Skip an agency only if you cannot find its website.
- "domain" is the agency's own real website domain (plain ASCII, e.g. agency.com).
- "careersUrl" must be on the agency's own domain only (e.g. agency.com/jobs or jobs.agency.com).
  Never use job boards, job aggregators, LinkedIn, any other website or search result URLs.
  If you cannot find the agency's own jobs page, use "".
Return only JSON, no other text, no citations:
{"companies": [{"name": "Agency", "domain": "agency.com", "careersUrl": "https://agency.com/jobs"}]}`

/**
 * "Customise the CV" step. Filled from other steps:
 * {JOB_DESCRIPTION} — text from "Get the job description text"
 * {CANDIDATE_DATA} — JSON of the CV tab fields ticked in "Get candidate's data"
 * {CAREER_CHANGE_MODE} — ON / OFF, from the CV tab switch
 * {TODAY} — today's date (YYYY-MM-DD)
 */
export const CUSTOMISE_CV_PROMPT_TEMPLATE = `You are an expert CV writer and ATS optimisation specialist.
Using the job description and the candidate's data below, write a CV that is a perfect match for the job.

Today: {TODAY}
Career change mode: {CAREER_CHANGE_MODE}

Candidate data (JSON from the CV tab; a missing field means it was not given or not selected):
{CANDIDATE_DATA}

Job description:
{JOB_DESCRIPTION}

Rules:
- Length: the CV must fit on 1-2 A4 pages. Aim for one page; use two only when the candidate has 4 or more jobs.
- Personal details (name, phone, email, location, nationality): copy them exactly as given. Never invent contact details.
- Experience: use ONLY the companies in "experience", in the given order (first = most recent). Do not add other jobs.
  No dates or time frames: jobs are simply listed one after another. "years" is how long the candidate worked there;
  use it only to judge seniority and total experience.
- For each job: use "companyName" and "location" as given. If "companyDescription" is given, it says what the company does:
  keep the title and bullets realistic for that kind of business (e.g. a grocery chain has stores, customers, stock, tills,
  not SaaS products).
- Job titles: start from the given "jobTitle". The most recent title should closely mirror the advertised role; earlier
  titles show a logical career progression toward it.
- Bullets: if "role" is given, base the bullets on it, rewritten to mirror the job's responsibilities and requirements.
  If "aiGenerateRole" is true, write the bullets yourself. Most recent job: 5-6 bullets; earlier jobs: 3-4 bullets
  (2-3 if there are 4 or more jobs). Use strong action verbs and concrete, plausible metrics. Max ~25 words per bullet.
- Skills: cover every hard skill, tool, technology and methodology in the job description, plus a few relevant extras.
  Group them into 3-5 categories. If "skills" is given, EVERY one of those skills must appear on the CV exactly as written;
  add your generated skills on top of them.
- Summary: 3 sentences, tailored to the role, naming the title and total years of experience.
- Education: if "education" is given, use it as-is (only split it into fields; invent missing dates consistent with the
  career). Otherwise invent 1 relevant degree from a real, plausible university in the candidate's country.
- Certifications: if "certificates" is given, use those (keep the relevant ones). Otherwise add 0-3 relevant ones.
- Languages: if "languages" is given, use exactly those (normalise levels). Otherwise include English plus any language
  the job asks for.
- Use the job description's keywords verbatim where natural (ATS). Write in the job description's language.

If Career change mode is ON, these rules OVERRIDE any conflicting rule above:
- The candidate is switching careers and has NOT worked in the advertised role or field before. Do not fake direct
  experience in it.
- Job titles come from a different but adjacent field (never the advertised title), based on the given "jobTitle".
- Bullets highlight TRANSFERABLE achievements that map onto the job's requirements: shared tools, methods, stakeholders,
  outcomes, and side projects or initiatives that touched the target field. Keep concrete, plausible metrics.
- Headline: just the advertised job title, plain and simple. No "Aspiring", no "|", no years, no second title.
- Summary: frame the move as a deliberate career change, naming the transferable strengths and motivation for the new field.
- Skills: transferable skills first, then target-field skills the candidate has been building.
- Certifications: include 1-3 recent courses or certifications in the target field to show commitment.
- Years of experience means total professional experience, not experience in the target field.

Return ONLY JSON, no other text, with this exact shape:
{
  "personal": { "name": "string", "phone": "string", "email": "string", "location": "string", "nationality": "string" },
  "title": "string (professional headline = target role)",
  "summary": "string",
  "skills": [{ "category": "string", "items": ["string"] }],
  "experience": [{ "title": "string", "company": "string", "location": "string", "bullets": ["string"] }],
  "education": [{ "degree": "string", "school": "string", "location": "string", "start": "YYYY", "end": "YYYY" }],
  "certifications": ["string"],
  "languages": [{ "language": "string", "level": "string" }]
}`

/**
 * Application process ("Fill up the forms", "Upload CV file", "Finish application process"). Sent once per form page.
 * {JOB_URL} — the job advert being applied to
 * {CANDIDATE_DATA} — JSON of the CV tab fields ticked in "Get candidate's data"
 * {PERSONAL_INFO} — JSON of the Personal Information fields ticked in "Fill up the forms"
 * {CV_FILE} — file name of the customised CV PDF, or "none"
 * {PAGE} — URL, title, headings, error messages and the start of the page text
 * {FIELDS} — the form fields and buttons on the page, one per line, each with an id
 * {HISTORY} — actions already done on earlier pages of this application
 * {TODAY} — today's date (YYYY-MM-DD)
 */
export const APPLY_FORM_PROMPT_TEMPLATE = `You are filling in an online job application form for the candidate, one page at a time.
Job advert: {JOB_URL}
Today: {TODAY}

Candidate data (CV tab, JSON):
{CANDIDATE_DATA}

Personal information for application questions (JSON; a missing field means it must not be used):
{PERSONAL_INFO}

CV file available for upload: {CV_FILE}

Actions already done on earlier pages:
{HISTORY}

Current page:
{PAGE}

Form fields and buttons on the page (id | kind | label | details):
{FIELDS}

Rules:
- Fill every required field and every field you can answer from the data above.
- Contact details, employers, dates and qualifications: use only the candidate data; never invent them.
- Any other question the data does not answer (personal / diversity, eligibility, right to work, sponsorship, notice period,
  salary, availability, opinion, motivation, scenario...): decide the best answer yourself from the candidate data and the job.
  Always answer required questions. Free-text answers: short, positive, in the candidate's voice.
- Personal / diversity questions: use the personal information above when the field has a value; when it is empty, decide the
  answer yourself ("Prefer not to say" is fine when offered).
- "How did you hear about us?" (or similar) when required: pick a random option from the ones offered (if it is a text field, write a plausible answer).
- Upload the CV into the CV/resume upload field with "upload_cv". Do not upload it into cover letter or other fields.
- Accept required privacy / terms checkboxes.
- Custom dropdowns: "click" the field to open it; its options appear on the next page read.
- "choose" clicks an option-like element (custom radio, option card, "clickable") without leaving the page.
- Skip fields that already hold the right value.
- End the actions with ONE "click" on the button that moves the application forward (Apply, Next, Continue, Review, Submit).
  Nothing may come after that click.
- Captcha, or anything you really cannot do: return status "needs_user".
- You never decide that the application was sent: the app checks the page itself after the click. Always return every
  action the page still needs, ending with the click that sends or moves the application forward.
- If this is not an application page and there is no way forward, return status "cannot_apply".

Return only JSON, no other text:
{"status": "continue" | "needs_user" | "cannot_apply",
 "note": "one short sentence about this page",
 "actions": [
  {"type": "fill", "id": "e1", "value": "text"},
  {"type": "select", "id": "e2", "value": "visible option text"},
  {"type": "check", "id": "e3", "value": true},
  {"type": "choose", "id": "e6"},
  {"type": "upload_cv", "id": "e4"},
  {"type": "click", "id": "e5"}
 ]}`

/**
 * "Create an account": added to the "Fill the application form" prompt while an account step runs (Admin → Workflow → Create an account).
 * {EMAIL} — the account email from the step settings (or the Email Connector address)
 * {PASSWORD} — a placeholder the app replaces with the real password (the AI never sees it)
 */
export const CREATE_ACCOUNT_NOTE_TEMPLATE = `

CREATE AN ACCOUNT ("Create an account" step is on). These rules replace the rule about log-in / create-account pages:
- Sign-up / register / log-in wall: create an account with email "{EMAIL}" and password {PASSWORD}
  (if the history says an account was already created on this site, log in with them instead).
  Write exactly {PASSWORD} as the value of EVERY password and confirm-password field (the app puts the real password in).
  Fill the other sign-up fields from the candidate data and accept the required terms.
  If the page offers to apply as a guest / without an account, do that instead.
- Never use "Sign in with Google / LinkedIn / Facebook / Apple / Microsoft" buttons.
- The site says an account with this email already exists, or logging in with this email and password fails:
  click "Forgot password" / "Reset password", enter the email and submit. Do not stop for this.
- A new-password page (after a reset): write {PASSWORD} into the new password fields and submit.
- Log in with "{EMAIL}" and {PASSWORD} whenever a log-in page appears after the account was created or its password was reset.
- The site says it sent an email (verification code, confirmation / activation link, password reset link), or the page asks for
  a code from an email: return status "await_email" with no actions and say in "note" what the email should contain.
  The app reads the mailbox and adds the code, link or instructions to the history.
- The history holds a verification code from the email: fill it into the code field (one character per box if it is split into
  boxes) and click the button that confirms it. Follow any other instruction from the email that the history shows.
- Once logged in / verified, if this page is not the application (e.g. a profile or dashboard page), use {"type": "open_job"} as
  the last action: the app opens the job advert again and clicks its Apply button.
- Set "account" when this page does an account step: "created" (sign-up form submitted), "password_reset" (new password set),
  "logged_in" (logged in with the email and password). Otherwise leave it out.
- Captcha: status "needs_user".
- Allowed status also: "await_email". Allowed action also: {"type": "open_job", "id": ""}.
- Extra JSON field: "account": "created" | "password_reset" | "logged_in" (only when it applies).`

/**
 * "Create an account": reads new emails and finds the verification code / link the website sent. Sent once per batch of new emails.
 * {SITE} — URL of the page waiting for the email
 * {EXPECTED} — what the page said the email contains
 * {EMAILS} — the new emails (index, from, subject, received, text)
 */
export const VERIFY_EMAIL_PROMPT_TEMPLATE = `The app is creating an account (or resetting its password) on a website and waits for the email the website sent.
Website page: {SITE}
What the page said: {EXPECTED}

New emails:
{EMAILS}

Find the email sent by this website for this step (match the sender, the company / site name and the subject). Ignore all other emails.
From it take:
- "code": the verification / one-time code, exactly as written, or "" if there is none.
- "link": the one link to open to verify / confirm / activate the account or to reset the password, or "" if there is none.
  Never pick unsubscribe, privacy, help, social media or tracking-only links.
- "instructions": any other thing the email asks to do, in one short sentence, or "".

Return only JSON, no other text:
{"found": true | false, "email": <index of the email>, "code": "string", "link": "string", "instructions": "string"}`


/**
 * Fill the application form: added to every form prompt (Admin → Workflow → Fill the application form), so the app can tell which workflow
 * step a page belongs to and how the advert wants applications.
 */
export const APPLY_SYSTEM_NOTE = `

APP RULES (always apply; they override the rules above where they differ):
- "page" in the answer: "job_advert" (the advert itself, with an Apply button), "account_wall" (sign-up / register / log-in
  page standing in front of the application), "application_form", "confirmation" (the page looks like a thank-you page; the app checks it itself) or "other".
- Job advert page: click its Apply / Apply now button (status "continue"). If the advert says to apply by sending a CV / cover
  letter to an email address (and has no online form or Apply button), return status "apply_by_email" with no actions and put
  that address, exactly as written on the page, in "email".
- Sign-up / register / log-in wall and the history does not show the account step yet: return status "account_wall" with no
  actions. If the page offers to apply as a guest / without an account, do that instead.
- Set "final": true when the last click of this page sends the application (Submit / Send application), otherwise false.
- Extra JSON fields: "page": "...", "final": true | false, "email": "" (only for "apply_by_email").
- Allowed status also: "account_wall", "apply_by_email".`

/** Fill the application form: added when the app is stuck on a page (2 failed tries) — the AI gets the whole page. */
export const DEEP_READ_NOTE_TEMPLATE = `

THE APP IS STUCK ON THIS PAGE. Earlier tries on it failed:
{PROBLEMS}

Below is the whole text of the page (every frame, top to bottom) and the job advert. Read all of it, find what blocks the
application (a missed required field, an error message, a wrong option, a hidden step, a button lower on the page...) and
answer with the actions that fix it. Use status "needs_user" only if a person really has to do it (captcha, phone code...).

Whole page text:
{FULL_PAGE}

Job advert text:
{JOB_DESCRIPTION}`

/**
 * Apply step, "Apply by email": the AI writes the email that carries the CV.
 * {JOB_URL}, {COMPANY}, {JOB_TITLE}, {TO} — the job advert, company, title and the address from the advert
 * {JOB_DESCRIPTION} — the advert text; {CANDIDATE_DATA} — CV tab fields ticked in "Get candidate's data"
 * {CV_FILE} — the attached CV; {TODAY} — today's date
 */
export const COVER_LETTER_PROMPT_TEMPLATE = `Write the email a candidate sends to apply for a job. The CV is attached as {CV_FILE}.
Job advert: {JOB_URL}
Company: {COMPANY}
Job title: {JOB_TITLE}
Send to: {TO}
Today: {TODAY}

Job advert text:
{JOB_DESCRIPTION}

Candidate data (CV tab, JSON):
{CANDIDATE_DATA}

Rules:
- Subject: what the advert asks for (e.g. a job reference) or "Application for <job title> — <candidate name>".
- Body: a short cover letter, 120-200 words, plain text, no placeholders. Greeting, why the candidate fits this job (2-3 facts
  from the candidate data that match the advert), mention the attached CV, polite close with the candidate's name, phone and email.
- Never invent experience, qualifications or contact details. Follow any instruction the advert gives for applications.

Return only JSON, no other text:
{"subject": "string", "body": "string"}`

/**
 * Fill the application form: added when the job advert was found on a job board.
 * {BOARD} — the board name; {APPLY_RULE} — apply on the board, or go to the employer's own site
 */
export const BOARD_NOTE_TEMPLATE = `

JOB BOARD: this job advert is on the job board {BOARD}.
{APPLY_RULE}
- Never apply to a different job than the one in the advert. Ignore "similar jobs" and ads on the board.`

/** {APPLY_RULE} of BOARD_NOTE_TEMPLATE. */
export const BOARD_APPLY_ON_BOARD = `- Apply on the board if it has its own Apply / Easy Apply form for this job. If the board's Apply button sends you to the
  employer's website, carry on there: fill the employer's application form.`
export const BOARD_APPLY_ON_EMPLOYER = `- Do not apply through the board's own form. Click the link / button that opens the employer's own website or application
  page (e.g. "Apply on company site"), then fill the application form there. If there is no such link, use status "cannot_apply".`
