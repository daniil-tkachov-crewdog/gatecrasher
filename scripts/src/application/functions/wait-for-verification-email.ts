// "Create an account": reads the mailbox (inbox + spam) until the website's email arrives, then asks the AI for the
// verification code, link and instructions. Ported from Job Spammer createAccount.ts (waitForVerificationEmail).
// This is the "sync when the app needs it": the mailbox is read only while waiting for a verification email.
import { fillTemplate } from '../../shared/template';
import { VERIFY_EMAIL_PROMPT_TEMPLATE } from '../../shared/contracts';
import { fetchNewEmails } from '../../email/functions/fetch-new-emails';
import type { EmailWithText, MailboxCredentials } from '../../email/types';
import type { AiAnswer, WorkflowLog } from '../../pipeline/types';
import type { AccountContext } from './create-account';

/** How often the mailbox is checked while waiting. */
const POLL_MS = 10_000;
/** Emails received this long before the wait started still count (the sign-up click came first; clocks differ). */
const LOOKBACK_MS = 3 * 60_000;
const EMAIL_TEXT_CHARS = 4_000;
const MAX_EMAILS_PER_ASK = 6;

export interface VerificationEmail {
  code: string;
  link: string;
  instructions: string;
  subject: string;
}

export interface VerificationDeps {
  log: WorkflowLog;
  ai(prompt: string): Promise<AiAnswer>;
  signal: AbortSignal;
  /** Defaults to the real IMAP read; replaceable in tests. */
  fetchEmails?: (creds: MailboxCredentials, since: number, skip: Set<string>) => Promise<EmailWithText[]>;
  /** Defaults to 10 s; replaceable in tests. */
  pollMs?: number;
  /** Admin "read the verification email" prompt ({SITE}, {EXPECTED}, {EMAILS}); default = VERIFY_EMAIL_PROMPT_TEMPLATE. */
  promptTemplate?: string;
}

const msg = (err: unknown): string => (err instanceof Error ? err.message : String(err));

export const emailBlock = (e: EmailWithText, i: number): string =>
  `[${i}] From: ${e.from}\nSubject: ${e.subject}\nReceived: ${new Date(e.date).toISOString()}\n${e.text.slice(0, EMAIL_TEXT_CHARS) || '(no text)'}`;

/** The AI's answer about the emails it was shown. */
export function parseVerificationAnswer(output: string): { found: boolean; email: number; code: string; link: string; instructions: string } {
  const start = output.indexOf('{');
  const end = output.lastIndexOf('}');
  const d = JSON.parse(start >= 0 && end > start ? output.slice(start, end + 1) : output) as Record<string, unknown>;
  const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
  return { found: d.found === true, email: Number(d.email), code: str(d.code), link: str(d.link), instructions: str(d.instructions) };
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
  });

/**
 * Waits for the website's email (code / link / instructions). `since` = when the account step started (epoch ms).
 * Returns null on timeout, stop or when no mailbox is connected. Never throws.
 */
export async function waitForVerificationEmail(
  deps: VerificationDeps,
  ctx: AccountContext,
  siteUrl: string,
  expected: string,
  since: number,
  who: string,
): Promise<VerificationEmail | null> {
  const fetchEmails = deps.fetchEmails ?? fetchNewEmails;
  const mailbox = ctx.mailbox;
  if (!mailbox) return null;
  const task = await deps.log.task('apply', `Step 4: Create an account — waiting for the verification email${who}`, `${mailbox.email}\n${expected}`);
  const end = Date.now() + ctx.waitMs;
  let lastError = '';
  while (!deps.signal.aborted && Date.now() < end) {
    try {
      const emails = (await fetchEmails(mailbox, since - LOOKBACK_MS, ctx.seen)).slice(0, MAX_EMAILS_PER_ASK);
      if (emails.length) {
        const prompt = fillTemplate(deps.promptTemplate || VERIFY_EMAIL_PROMPT_TEMPLATE, { SITE: siteUrl, EXPECTED: expected || '—', EMAILS: emails.map(emailBlock).join('\n\n') });
        const ai = await deps.log.task('ai', `AI task: read the verification email${who}`, prompt);
        const res = await deps.ai(prompt);
        await ai.end('done');
        await deps.log.add('ai', `AI output (${res.model}): verification email${who}`, res.output);
        const r = parseVerificationAnswer(res.output);
        const hit = r.found ? emails[r.email] : undefined;
        if (hit && (r.code || r.link || r.instructions)) {
          ctx.seen.add(hit.id);
          await task.end('done', { details: `${hit.subject}\nCode: ${r.code || '—'}\nLink: ${r.link || '—'}\nInstructions: ${r.instructions || '—'}` });
          return { code: r.code, link: r.link, instructions: r.instructions, subject: hit.subject };
        }
        // None of these is the site's email: do not send them again.
        emails.forEach((e) => ctx.seen.add(e.id));
      }
    } catch (err) {
      if (deps.signal.aborted) break;
      if (msg(err) !== lastError) await deps.log.add('error', `Could not read the mailbox${who}`, msg(err));
      lastError = msg(err);
    }
    await sleep(deps.pollMs ?? POLL_MS, deps.signal);
  }
  await task.end(deps.signal.aborted ? 'stopped' : 'failed', { details: deps.signal.aborted ? 'Stopped' : `No verification email within ${Math.round(ctx.waitMs / 1000)}s` });
  return null;
}
