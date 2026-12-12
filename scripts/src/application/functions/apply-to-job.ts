// Application stage for one job advert, after its CV is ready. Steps (Admin → Workflow; prompts, models and rules there):
// 4 "Create an account"       — only when the site puts a sign-up / log-in wall in front of the form; skipped otherwise.
// 5 "Fill the application form" — the AI reads each page (fields with ids) and answers with actions the app carries out.
//                                 Personal Information fields that are filled in are used; anything else the AI decides.
// 6 "Apply"                   — the click that sends the application and its confirmation; or, when the advert asks to
//                                 apply by email, the CV + an AI cover letter sent from the user's mailbox.
// Adverts from a job board: applied to on the board when its "Apply on board" tick is on and it has its own form;
// otherwise the app follows the advert to the employer's own site.
// Stuck (the same error twice on a page, or the AI cannot go on): the AI reads the whole page and the job advert and tries
// again; if that fails too, it asks the user for help in the Browser tab (see pipeline/ask-for-help.ts).
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { BOARD_APPLY_ON_BOARD, BOARD_APPLY_ON_EMPLOYER, type CvFile, type SiteAccountStatus } from '../../shared/contracts';
import { fillTemplate } from '../../shared/template';
import { loadCandidateProfile } from '../../cv/functions/load-candidate-profile';
import { removeCvAfterApplication } from '../../cv/functions/purge-cvs';
import { aiLabel, errText, extractJson, stepAi } from '../../job-search/functions/page-utils';
import { askUserForHelp } from '../../pipeline/ask-for-help';
import type { JobAdvert, StepLog, WorkflowContext } from '../../pipeline/types';
import { buildAccountContext, findSiteAccount, generatePassword, recordAccount, withPassword, type AccountContext } from './create-account';
import { isPageTimeout, PAGE_LOAD_MS, recoverPage, withTimeout } from '../../shared/page-timeouts';
import { formBlockers, judgeConfirmation, snapshot, waitForConfirmation } from './confirmation';
import { describeAction, describeFields, readFormPage, readFullText, runAction, waitForPage, type FormAction, type FormField, type FormPage } from './form-page';
import { applicationAddress, parseApplicationEmail, sendEmailApplication, smtpServer, COVER_LETTER_FORMAT } from './send-email-application';
import { waitForVerificationEmail } from './wait-for-verification-email';

/** Failed tries on one page before the app asks the user for help (from the first failure the AI reads the whole page). */
const ASK_HELP_AFTER = 3;
/** How long the app watches the page for a confirmation after a click that sends the application. */
const CONFIRM_WAIT_FINAL_MS = 15_000;
const CONFIRM_WAIT_MS = 3_000;

/**
 * Hardwired, not editable in Admin: added after every form prompt (also overrides older saved prompts that still ask the
 * AI to say "submitted"). The app alone decides whether the application was sent.
 */
export const SCRIPT_SUBMIT_RULES = `

HARD RULES OF THE APP (override everything above):
- You never decide that the application was sent. The app checks the page itself after its clicks. Never return status
  "submitted".
- Always return EVERY action the page still needs: fill / select / tick / choose / upload_cv for every required or
  unanswered field, then ONE click on the button that sends or moves the application forward. An answer without
  actions is only allowed for "needs_user", "cannot_apply", "account_wall", "await_email" and "apply_by_email".
- If the page still shows the form (or did not move on after the last try), something is missing: find it (empty
  required fields, unticked required boxes, error messages, a missing CV file, a button lower on the page) and fix it.
- "upload_cv" only on a file / attach / upload field of the CV, never on a text field.
- "id" is ALWAYS one of the ids listed in the fields above (e1, e2, ...). Never make up an id or use a field name.
- A dropdown or a field that suggests values while typing (location, country, school...): "select" with the option text
  as it appears; the app opens the list and picks it. If an earlier try said "Option ... not found; the options are",
  answer with one of those options exactly.`;

/**
 * Phone number rule for the form AI: the candidate's number in national and international form, so a form with a
 * country code picker gets the number without its leading 0 (UK 07555 872910 → +44 / 7555872910). '' when no phone.
 */
export function phoneRule(phone: string): string {
  const raw = phone.trim();
  const digits = raw.replace(/[^\d+]/g, '');
  if (!digits) return '';
  let intl = '';
  if (digits.startsWith('+')) intl = digits;
  else if (digits.startsWith('00')) intl = `+${digits.slice(2)}`;
  else if (/^0\d{10}$/.test(digits)) intl = `+44${digits.slice(1)}`; // UK national number
  const m = /^\+(44|1|\d{2,3})(\d{6,})$/.exec(intl);
  const lines = [
    '',
    '- Phone fields:',
    intl ? `  the candidate's number is ${intl} in international form${m ? ` (country code +${m[1]}, number without it: ${m[2]})` : ''}.` : `  the candidate's number is ${raw}.`,
    '  When the phone field has its own country / dial code picker, set the picker to that country and fill the number',
    `  WITHOUT the country code and without a leading 0${m ? ` (${m[2]})` : ''}. When there is one phone field only, fill the full`,
    `  international form${intl ? ` (${intl})` : ''}. If the page says the number is invalid or too long, fix it this way.`,
  ];
  return lines.join('\n');
}

const MAX_HISTORY_LINES = 60;
const MAX_DESCRIPTION_CHARS = 12_000;

export type ApplyStatus = 'submitted' | 'unsuccessful' | 'action-required';

export interface ApplyResult {
  status: ApplyStatus;
  reason: string;
}

export interface ApplyOptions {
  /** No job comes after this one (an unanswered help request then stops the workflow). */
  isLast: boolean;
}

type AiStatus = 'continue' | 'needs_user' | 'cannot_apply' | 'await_email' | 'account_wall' | 'apply_by_email';
const STATUSES: AiStatus[] = ['continue', 'needs_user', 'cannot_apply', 'await_email', 'account_wall', 'apply_by_email'];
const ACTION_TYPES = new Set(['fill', 'select', 'check', 'choose', 'click', 'upload_cv', 'open_job']);
const ACCOUNT_STATUSES: SiteAccountStatus[] = ['created', 'password_reset', 'logged_in'];

export interface FormAnswer {
  status: AiStatus;
  /** The AI claimed the application was sent ("submitted" / page "confirmation"). Never trusted: the app checks the page. */
  claimedSent: boolean;
  note: string;
  page: string;
  final: boolean;
  email: string;
  account: SiteAccountStatus | null;
  actions: FormAction[];
}

/** The AI's answer for one page. Throws if it is not usable. */
export function parseFormAnswer(output: string): FormAnswer {
  const d = extractJson(output) as Record<string, unknown>;
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('The AI answer is not a JSON object');
  const raw = String(d.status ?? '');
  // "submitted" from the AI is not a status: its actions are carried out like any other page, then the app checks.
  const status = (raw === 'submitted' ? 'continue' : raw) as AiStatus;
  if (!STATUSES.includes(status)) throw new Error(`Unknown status "${String(d.status)}" in the AI answer`);
  const actions = (Array.isArray(d.actions) ? d.actions : [])
    .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object' && ACTION_TYPES.has(String((a as Record<string, unknown>).type)))
    .map((a): FormAction => {
      const type = String(a.type) as FormAction['type'];
      const id = String(a.id ?? '');
      if (type === 'fill' || type === 'select') return { type, id, value: String(a.value ?? '') };
      if (type === 'check') return { type, id, value: a.value !== false && a.value !== 'false' };
      if (type === 'open_job') return { type };
      return { type, id };
    });
  const account = ACCOUNT_STATUSES.includes(d.account as SiteAccountStatus) ? (d.account as SiteAccountStatus) : null;
  return {
    status,
    claimedSent: raw === 'submitted' || d.page === 'confirmation',
    note: typeof d.note === 'string' ? d.note.trim() : '',
    page: typeof d.page === 'string' ? d.page : '',
    final: d.final === true,
    email: typeof d.email === 'string' ? d.email : '',
    account,
    actions,
  };
}

/**
 * The AI sometimes answers with a made-up id ("full_name", "cv_upload", "name") instead of the e-id it was given. The
 * script maps it to the real field: a CV upload goes to the CV / resume file field; anything else to the one field
 * whose label holds all the words of the made-up id. Unknown → the action stays as it is (and fails with that id).
 */
export function resolveActionId(a: FormAction, fields: FormField[]): FormAction {
  if (!('id' in a) || !a.id || /^e\d+$/.test(a.id) && fields.some((f) => f.id === a.id)) return a;
  const isFile = (f: FormField) => f.kind === 'file' || /\b(attach|upload|resume|cv)\b/i.test(f.label) && f.kind === 'button';
  if (a.type === 'upload_cv') {
    const files = fields.filter(isFile);
    const cv = files.find((f) => /cv|resume|résumé|curriculum/i.test(f.label)) ?? files[0];
    return cv ? { ...a, id: cv.id } : a;
  }
  const words = a.id
    .toLowerCase()
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !['field', 'input', 'id', 'the', 'your'].includes(w));
  if (!words.length) return a;
  const wantButton = a.type === 'click';
  const candidates = fields.filter((f) => ((f.kind === 'button' || f.kind === 'link') === wantButton || a.type === 'choose') && words.every((w) => f.label.toLowerCase().includes(w)));
  return candidates.length ? { ...a, id: candidates[0]!.id } : a;
}

/** Personal Information for the prompt: fields ticked by the admin; empty ones are sent as "" so the AI decides them. */
export function personalInfoJson(ctx: WorkflowContext): string {
  const { personalInfo } = ctx.settings.application;
  const formFields = ctx.settings.form.formFields;
  const out = Object.fromEntries(Object.entries(personalInfo).filter(([k]) => formFields[k as keyof typeof formFields]).map(([k, v]) => [k, v.trim()]));
  return JSON.stringify(out, null, 2);
}

const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

const fileSafe = (name: string) => name.replace(/[\\/:*?"<>|]+/g, '-');

/** Downloads the CV PDF to a temp folder (upload fields and email attachments need a file). */
async function cvOnDisk(ctx: WorkflowContext, cv: CvFile): Promise<{ path: string; cleanup: () => Promise<void> }> {
  const { data, error } = await ctx.db.storage.from('cvs').download(cv.storagePath);
  if (error || !data) throw new Error(`Could not read the CV file: ${error?.message ?? 'not found'}`);
  const dir = await mkdtemp(join(tmpdir(), 'gc-cv-'));
  const path = join(dir, fileSafe(cv.fileName) || 'CV.pdf');
  await writeFile(path, Buffer.from(await data.arrayBuffer()));
  return { path, cleanup: () => rm(dir, { recursive: true, force: true }).catch(() => undefined) };
}

/** Applies to one job. Returns null if the run was stopped. Never throws. */
export async function applyToJob(ctx: WorkflowContext, job: JobAdvert, cv: CvFile, opts: ApplyOptions): Promise<ApplyResult | null> {
  const who = ` — ${job.company}${job.title ? `: ${job.title}` : ''}`;
  const app = ctx.settings.application;
  const { account: accountRules, form: formRules, apply: applyRules } = ctx.settings;
  const maxPages = formRules.maxPages;
  let file: Awaited<ReturnType<typeof cvOnDisk>> | null = null;

  // Timed log entries of steps 4-6 (opened when the step starts, closed when it ends).
  let accountStep: StepLog | null = null;
  let formStep: StepLog | null = null;
  let applyStep: StepLog | null = null;
  const endSteps = async (outcome: 'done' | 'failed' | 'stopped', details?: string) => {
    for (const s of [accountStep, formStep, applyStep]) await s?.end(outcome, details ? { details } : undefined);
    accountStep = formStep = applyStep = null;
  };
  const result = async (status: ApplyStatus, reason: string): Promise<ApplyResult> => {
    await endSteps(status === 'submitted' ? 'done' : 'failed', reason);
    if (status === 'submitted') {
      await ctx.log.add('apply', `Application submitted${who}`, `${job.url}\n${reason}`);
      // Settings → Applications "Keep CVs for: Delete after application".
      if (ctx.settings.cvRetention === 'after-application') {
        const removed = await removeCvAfterApplication(ctx.db, ctx.userId, cv.id).catch(() => [] as string[]);
        if (removed.length) await ctx.log.add('cv', `CV deleted after the application: ${removed.join(', ')}${who}`);
      }
    }
    else await ctx.log.add(status === 'action-required' ? 'apply' : 'error', `Application not sent${who}`, `${job.url}\n${reason}`);
    return { status, reason };
  };
  const stopped = async (): Promise<null> => {
    await endSteps('stopped');
    return null;
  };

  try {
    file = await cvOnDisk(ctx, cv);
    const page: Page = await ctx.page();
    const candidate = loadCandidateProfile(ctx.settings.cvProfile, ctx.settings.cv.candidateFields).json;
    const personal = personalInfoJson(ctx);
    const phoneHint = phoneRule(ctx.settings.cvProfile?.phone ?? '');
    const description = (cv.jobDescription || '').slice(0, MAX_DESCRIPTION_CHARS);
    const history: string[] = [];
    const remember = (line: string) => {
      history.push(line);
      if (history.length > MAX_HISTORY_LINES) history.splice(0, history.length - MAX_HISTORY_LINES);
    };

    let account: AccountContext | null = null;
    let accountSince = 0;
    // Stuck detection: problems seen on the current page; deep = the AI gets the whole page next time.
    let lastSignature = '';
    let problems: string[] = [];
    let deep = false;
    let expectChange = false;
    /** The page just before the app's last actions: a confirmation must be new compared with it. */
    let beforeLastActions: { url: string; text: string } | null = null;
    /** Script check: the application was sent. */
    const sent = async (evidence: string): Promise<ApplyResult> => {
      if (!applyStep) applyStep = await ctx.log.task('apply', `Step 6: Apply${who}`, page.url());
      return result('submitted', evidence);
    };

    const askHelp = async (problem: string): Promise<'done' | 'skip' | 'stopped'> => {
      const startUrl = page.url();
      const startSig = (await readFormPage(page).catch(() => null))?.signature ?? '';
      const answer = await askUserForHelp(ctx, {
        problem,
        who,
        isLast: opts.isLast,
        isDone: async () => page.url() !== startUrl && (await readFormPage(page).catch(() => null))?.signature !== startSig,
      });
      if (answer === 'done') {
        remember('The user fixed the page by hand in the Browser tab.');
        problems = [];
        deep = false;
        lastSignature = '';
      }
      return answer;
    };
    /** A failed try on this page. From the first one the AI reads the whole page; after ASK_HELP_AFTER the user is asked. */
    const failed = async (problem: string): Promise<'retry' | 'skip' | 'stopped'> => {
      problems.push(problem);
      await ctx.log.add('error', `Fill the application form: ${problem}${who}`, page.url());
      if (!deep) {
        deep = true;
        await ctx.log.add('system', `Stuck on this page — the AI reads the whole page and the job advert${who}`, problems.join('\n'));
      }
      if (problems.length < ASK_HELP_AFTER) return 'retry';
      const answer = await askHelp(problem);
      return answer === 'done' ? 'retry' : answer;
    };

    await ctx.log.add('apply', `Application started${who}`, `${job.url}\nCV: ${cv.fileName}`);
    await withTimeout(page.goto(job.url, { waitUntil: 'domcontentloaded', timeout: PAGE_LOAD_MS }), PAGE_LOAD_MS + 1_000, 'Open the job advert');
    await waitForPage(page);
    const boardNote = job.board
      ? fillTemplate(formRules.boardNote, { BOARD: job.board.name, APPLY_RULE: job.board.applyOnBoard ? BOARD_APPLY_ON_BOARD : BOARD_APPLY_ON_EMPLOYER })
      : '';
    if (job.board) {
      await ctx.log.add('apply', `Job board advert (${job.board.name}): ${job.board.applyOnBoard ? 'apply on the board if it has its own form, else on the employer site' : 'apply on the employer site'}${who}`, job.url);
    }
    let lastHost = hostOf(page.url());

    for (let i = 0; i < maxPages; i++) {
      if (!(await ctx.checkpoint())) return stopped();
      // A confirmation that showed up late (after the last check) still counts; only the script decides.
      if (beforeLastActions) {
        const late = judgeConfirmation(beforeLastActions, await snapshot(page));
        if (late.confirmed) return sent(late.evidence);
      }
      const form: FormPage = await readFormPage(page);
      const host = hostOf(form.url);
      if (host && lastHost && host !== lastHost) {
        remember(`--- moved to another website: ${host}`);
        await ctx.log.add('apply', `Moved from ${lastHost} to ${host}${who}`, form.url);
      }
      if (host) lastHost = host;
      if (form.signature !== lastSignature) {
        // Moved on: a new page (or the page changed).
        if (lastSignature) remember(`--- next page: ${form.url}`);
        lastSignature = form.signature;
        problems = [];
        deep = false;
        expectChange = false;
      } else if (expectChange) {
        expectChange = false;
        const blockers = formBlockers(form.fields);
        const next = await failed(
          `the page did not move on after the actions — something is still missing${blockers.length ? `: ${blockers.join('; ')}` : ' (a field, a tick box, an error message or a button lower on the page)'}`,
        );
        if (next === 'stopped') return stopped();
        if (next === 'skip') return result('action-required', `Stuck on ${form.url}: the page did not move on`);
      }

      // Ask the AI what to do on this page.
      let prompt =
        fillTemplate(formRules.fill.prompt, {
          JOB_URL: job.url,
          TODAY: new Date().toISOString().slice(0, 10),
          CANDIDATE_DATA: candidate,
          PERSONAL_INFO: personal,
          CV_FILE: cv.fileName,
          HISTORY: history.length ? history.join('\n') : '(nothing yet)',
          PAGE: form.summary,
          FIELDS: describeFields(form.fields),
        }) +
        formRules.systemNote +
        boardNote +
        (account?.note ?? '') +
        SCRIPT_SUBMIT_RULES +
        phoneHint;
      if (deep) {
        const blockers = formBlockers(form.fields);
        prompt += fillTemplate(formRules.deepReadNote, {
          PROBLEMS: problems.map((p) => `- ${p}`).join('\n'),
          FULL_PAGE: await readFullText(page),
          JOB_DESCRIPTION: description || '(not available)',
        });
        prompt += `\n\nFOUND BY THE APP ON THIS PAGE (fix every one of these in your actions):\n${
          blockers.length ? blockers.map((b) => `- ${b}`).join('\n') : '- no empty required field was detected: look for error messages, unticked consent boxes, custom dropdowns, a missing CV, or the real submit button'
        }`;
      }
      const task = await ctx.log.task('ai', `AI task: ${deep ? 'read the whole page and ' : ''}fill the application page${who}`, prompt);
      let answer: FormAnswer;
      try {
        const res = await ctx.ai(prompt, stepAi(formRules.fill));
        await task.end('done');
        await ctx.log.add('ai', `AI output (${aiLabel(res)}): application page${who}`, res.output);
        answer = parseFormAnswer(res.output);
      } catch (err) {
        if (ctx.signal.aborted) return stopped();
        await task.end('failed');
        const next = await failed(`the AI answer could not be used (${errText(err)})`);
        if (next === 'stopped') return stopped();
        if (next === 'skip') return result('action-required', `Stuck on ${form.url}: ${errText(err)}`);
        continue;
      }
      if (answer.note) remember(`Page ${form.url}: ${answer.note}`);

      // Step 5 starts on the first application form page (step 4 ends there if it ran).
      if (answer.page === 'application_form' && !formStep) {
        if (accountStep) {
          await accountStep.end('done');
          accountStep = null;
        }
        formStep = await ctx.log.task('apply', `Step 5: Fill the application form${who}`, form.url);
      }

      switch (answer.status) {
        case 'cannot_apply': {
          if (!deep) {
            deep = true;
            problems.push(`the AI found no way to apply: ${answer.note}`);
            await ctx.log.add('system', `No way to apply found — the AI reads the whole page and the job advert${who}`, answer.note);
            continue;
          }
          return result('unsuccessful', answer.note || 'No way to apply on this page');
        }

        case 'needs_user': {
          const next = await failed(answer.note || 'the AI needs a person for this page');
          if (next === 'stopped') return stopped();
          if (next === 'skip') return result('action-required', `Needed your help on ${form.url}: ${answer.note}`);
          continue;
        }

        case 'apply_by_email': {
          if (!(await ctx.checkpoint())) return stopped();
          const to = applicationAddress(answer.email, await readFullText(page));
          if (!to) {
            const next = await failed(`the advert asks to apply by email but the address "${answer.email}" is not on the page`);
            if (next === 'stopped') return stopped();
            if (next === 'skip') return result('action-required', 'Apply by email: no valid address found on the advert');
            continue;
          }
          applyStep = await ctx.log.task('apply', `Step 6: Apply — by email to ${to}${who}`, job.url);
          if (!applyRules.emailApply) return result('unsuccessful', `The advert asks to apply by email (${to}); applying by email is turned off`);
          if (!app.mailbox) {
            await ctx.log.add('action-required', `Email is not connected: cannot apply by email${who}`, `The advert asks to send the CV to ${to}. Connect a mailbox in Settings → Email Connector.`);
            return result('action-required', `Apply by email to ${to}: no mailbox connected (Settings → Email Connector)`);
          }
          const coverPrompt = fillTemplate(applyRules.coverLetter.prompt, {
            JOB_URL: job.url,
            COMPANY: job.company,
            JOB_TITLE: job.title || '(see the advert)',
            TO: to,
            TODAY: new Date().toISOString().slice(0, 10),
            JOB_DESCRIPTION: description || (await readFullText(page)),
            CANDIDATE_DATA: candidate,
            CV_FILE: cv.fileName,
          });
          const ai = await ctx.log.task('ai', `AI task: write the application email${who}`, coverPrompt);
          let mail: { subject: string; body: string };
          try {
            const res = await ctx.ai(coverPrompt, { format: COVER_LETTER_FORMAT, ...stepAi(applyRules.coverLetter) });
            await ai.end('done');
            await ctx.log.add('ai', `AI output (${aiLabel(res)}): application email${who}`, res.output);
            mail = parseApplicationEmail(res.output);
          } catch (err) {
            if (ctx.signal.aborted) return stopped();
            await ai.end('failed');
            return result('unsuccessful', `Apply by email: the email could not be written (${errText(err)})`);
          }
          if (!(await ctx.checkpoint())) return stopped();
          const server = smtpServer(app.smtp, app.mailbox.provider, app.mailbox.host);
          try {
            const id = await sendEmailApplication(app.mailbox, server, {
              to,
              subject: mail.subject,
              body: mail.body,
              cvPath: file.path,
              fromName: ctx.settings.cvProfile?.name?.trim() ?? '',
            });
            await ctx.log.add('apply', `Application email sent to ${to}${who}`, `From: ${app.mailbox.email}\nSubject: ${mail.subject}\nAttachment: ${cv.fileName}\n${id ? `Message id: ${id}\n` : ''}\n${mail.body}`);
            return result('submitted', `Sent by email to ${to}`);
          } catch (err) {
            await ctx.log.add('error', `Could not send the application email${who}`, `${server.host}:${server.port}\n${errText(err)}`);
            return result('unsuccessful', `Apply by email to ${to} failed: ${errText(err)}`);
          }
        }

        case 'account_wall': {
          if (account) {
            const next = await failed('the sign-up / log-in wall is still there');
            if (next === 'stopped') return stopped();
            if (next === 'skip') return result('action-required', `Stuck at the sign-up / log-in wall on ${form.url}`);
            continue;
          }
          // Step 4: Create an account.
          accountStep = await ctx.log.task('apply', `Step 4: Create an account${who}`, form.url);
          const email = app.account.email || app.mailbox?.email || '';
          let password = '';
          let reused = false;
          if (email) {
            const saved = await findSiteAccount(ctx.db, ctx.userId, form.url, email);
            if (saved?.passwordCipher) {
              try {
                password = ctx.secrets.decrypt(saved.passwordCipher);
                reused = true;
              } catch {
                /* unreadable: make a new one */
              }
            }
          }
          if (!password) password = app.account.generatePassword ? generatePassword() : app.account.password;
          const built = buildAccountContext({ enabled: accountRules.enabled, codeWaitSec: accountRules.codeWaitSec, noteTemplate: accountRules.accountNote, email, password, mailbox: app.mailbox });
          if (!built.context) {
            const why = accountRules.enabled ? `Create an account: ${built.missing.join('; ')}` : 'the site needs an account and creating accounts is turned off';
            await ctx.log.add('action-required', `Cannot create an account${who}`, `${form.url}\n${why}`);
            const answer = await askHelp(`${why}. Sign up or log in yourself in the Browser tab, then click "Done, continue".`);
            if (answer === 'stopped') return stopped();
            if (answer === 'skip') return result('action-required', `Sign-up / log-in needed on ${form.url}: ${why}`);
            continue;
          }
          account = built.context;
          accountSince = Date.now();
          remember(
            reused
              ? `Account step: an account with ${email} was already made on this site; log in with it (the saved password).`
              : `Account step: create an account with ${email}${app.account.generatePassword ? ' (unique password made by the app)' : ''}.`,
          );
          await ctx.log.add('apply', reused ? `Using the saved account${who}` : `Creating an account with ${email}${who}`, form.url);
          continue;
        }

        case 'await_email': {
          if (!account) {
            const next = await failed('the page waits for an email but no account step ran');
            if (next === 'stopped') return stopped();
            if (next === 'skip') return result('action-required', `Email verification needed on ${form.url}`);
            continue;
          }
          if (!account.mailbox) {
            await ctx.log.add(
              'action-required',
              `Email is not connected: the account cannot be created${who}`,
              `${form.url}\nThe website wants email verification (${answer.note || 'code / link by email'}). Connect a mailbox in Settings → Email Connector.`,
            );
            const help = await askHelp('the website wants email verification and no mailbox is connected. Verify the account yourself, then click "Done, continue".');
            if (help === 'stopped') return stopped();
            if (help === 'skip') return result('action-required', `Email verification needed on ${form.url}: no mailbox connected`);
            continue;
          }
          const found = await waitForVerificationEmail(
            { log: ctx.log, ai: (p) => ctx.ai(p, stepAi(accountRules.verifyEmail)), signal: ctx.signal, promptTemplate: accountRules.verifyEmail.prompt },
            account,
            form.url,
            answer.note,
            accountSince,
            who,
          );
          if (ctx.signal.aborted) return stopped();
          if (!found) {
            const next = await failed(`no verification email arrived in ${Math.round(account.waitMs / 1000)} s`);
            if (next === 'stopped') return stopped();
            if (next === 'skip') return result('action-required', `No verification email from ${form.url}`);
            continue;
          }
          remember(
            `Verification email "${found.subject}": code ${found.code || '—'}; link ${found.link ? 'opened by the app' : '—'}; instructions: ${found.instructions || '—'}`,
          );
          if (found.link) {
            await withTimeout(page.goto(found.link, { waitUntil: 'domcontentloaded', timeout: PAGE_LOAD_MS }), PAGE_LOAD_MS + 1_000, 'Open the email link').catch(() => undefined);
            await waitForPage(page);
          }
          continue;
        }

        case 'continue': {
          if (!answer.actions.length) {
            // The AI says it is sent: only the page can prove it.
            if (answer.claimedSent && beforeLastActions) {
              const c = await waitForConfirmation(page, beforeLastActions, CONFIRM_WAIT_MS, ctx.signal);
              if (c.confirmed) return sent(c.evidence);
            }
            const problem = answer.claimedSent
              ? 'the AI says the application was sent, but the page shows no confirmation — actions are still missing'
              : answer.note
                ? `no actions for this page (${answer.note})`
                : 'no actions for this page';
            const next = await failed(problem);
            if (next === 'stopped') return stopped();
            if (next === 'skip') return result('action-required', `Stuck on ${form.url}`);
            continue;
          }
          if (answer.account && account) await recordAccount(ctx.db, ctx.userId, ctx.log, form.url, account, answer.account, who, ctx.secrets.encrypt);
          if (answer.final && !applyStep) applyStep = await ctx.log.task('apply', `Step 6: Apply${who}`, form.url);
          const done: string[] = [];
          let actionError = '';
          const before = await snapshot(page);
          beforeLastActions = before;
          for (const raw of answer.actions) {
            if (ctx.signal.aborted) return stopped();
            const a = resolveActionId(raw, form.fields);
            try {
              await runAction(page, a, { value: (v) => withPassword(v, account), cvPath: file.path, jobUrl: job.url });
              done.push(describeAction(a, form.fields));
            } catch (err) {
              actionError = `${describeAction(a, form.fields)} failed: ${errText(err)}`;
              break;
            }
          }
          if (done.length) remember(done.join('; '));
          await ctx.log.add('apply', `Page actions${who}`, `${form.url}\n${[...done, actionError].filter(Boolean).join('\n')}`);
          await waitForPage(page);
          // Script check after the app's own clicks: a new confirmation on the page = sent. Nothing else counts.
          const clicked = answer.actions.some((a) => a.type === 'click' || a.type === 'choose');
          if (clicked && !ctx.signal.aborted) {
            const c = await waitForConfirmation(page, before, answer.final ? CONFIRM_WAIT_FINAL_MS : CONFIRM_WAIT_MS, ctx.signal);
            if (c.confirmed) return sent(c.evidence);
          }
          if (ctx.signal.aborted) return stopped();
          if (actionError) {
            lastSignature = (await readFormPage(page).catch(() => null))?.signature ?? lastSignature;
            const next = await failed(actionError);
            if (next === 'stopped') return stopped();
            if (next === 'skip') return result('action-required', `Stuck on ${form.url}: ${actionError}`);
            continue;
          }
          expectChange = true;
          continue;
        }
      }
    }
    return result('action-required', `Gave up after ${maxPages} pages without a confirmation`);
  } catch (err) {
    if (ctx.signal.aborted) return stopped();
    // The page stopped responding: give it up, clear the tab, next job.
    if (isPageTimeout(err)) await recoverPage(await ctx.page());
    await ctx.log.add('error', `Application error${who}`, errText(err));
    return result('unsuccessful', `Application error: ${errText(err)}`);
  } finally {
    await file?.cleanup();
  }
}
