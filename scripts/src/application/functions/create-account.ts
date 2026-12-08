// "Create an account" (Application Process): used by the application loop when a website puts a sign-up / log-in wall
// in front of the application form. Ported from Job Spammer core/workflow/steps/createAccount.ts + core/account/accountStore.ts.
// - Signs up with the Email Connector's address and the fixed password from the step settings. The AI only ever sees a
//   placeholder; the real password is typed in by the app (withPassword).
// - Account already exists → the AI resets the password through "Forgot password", then carries on.
// - Verification email → see wait-for-verification-email.ts.
// - Every account created or used is saved to Account → Storage → Accounts (public.website_accounts).
// Not wired yet: the Application stage calls these once it is ported.
import type { Db } from '../../shared/db';
import { fillTemplate } from '../../shared/template';
import { CREATE_ACCOUNT_NOTE_TEMPLATE, type SiteAccountStatus } from '../../shared/contracts';
import type { MailboxCredentials } from '../../email/types';
import type { WorkflowLog } from '../../pipeline/types';

/** Written by the AI into password fields; replaced with the real password when typed. */
export const PASSWORD_TOKEN = '{{ACCOUNT_PASSWORD}}';

export interface AccountContext {
  /** Mailbox the accounts are made with (Email Connector); also read for verification emails. */
  mailbox: MailboxCredentials;
  /** Fixed password from the step settings. Never sent to the AI. */
  password: string;
  /** How long to wait for a verification email. */
  waitMs: number;
  /** Added to the "Fill up the forms" prompt. */
  note: string;
  /** Email ids already used or judged not to be from the site. */
  seen: Set<string>;
}

export interface AccountContextInput {
  enabled: boolean;
  codeWaitSec: number;
  /** Fixed account password ('' if none saved). */
  password: string;
  /** Email Connector mailbox; password '' if none saved. */
  mailbox: MailboxCredentials;
}

/** The account context if the step is on and ready; `missing` lists why not when it is on but cannot run. */
export function buildAccountContext(input: AccountContextInput): { context: AccountContext | null; missing: string[] } {
  if (!input.enabled) return { context: null, missing: [] };
  const missing = [
    !input.mailbox.email || !input.mailbox.password ? 'no mailbox linked in Settings → Email Connector' : '',
    !input.password ? 'no password set in the step settings' : '',
  ].filter(Boolean);
  if (missing.length) return { context: null, missing };
  return {
    context: {
      mailbox: input.mailbox,
      password: input.password,
      waitMs: input.codeWaitSec * 1000,
      note: fillTemplate(CREATE_ACCOUNT_NOTE_TEMPLATE, { EMAIL: input.mailbox.email, PASSWORD: PASSWORD_TOKEN }),
      seen: new Set(),
    },
    missing: [],
  };
}

/** Replaces the password placeholder with the real password. */
export const withPassword = (value: string, ctx: AccountContext | null): string =>
  ctx && value.includes(PASSWORD_TOKEN) ? value.split(PASSWORD_TOKEN).join(ctx.password) : value;

/** Website domain of a page, e.g. careers.company.com. */
export function siteDomain(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Adds or updates the account of the website at `url` (one per domain + email). Throws on failure. */
export async function saveSiteAccount(db: Db, userId: string, url: string, email: string, status: SiteAccountStatus): Promise<void> {
  const { error } = await db.from('website_accounts').upsert(
    { user_id: userId, website_domain: siteDomain(url), login_url: url, login_email: email, last_status: status, last_used_at: new Date().toISOString() },
    { onConflict: 'user_id,website_domain,login_email' },
  );
  if (error) throw new Error(error.message);
}

/** Logs the account step and saves it to Account → Storage → Accounts. Never throws. */
export async function recordAccount(db: Db, userId: string, log: WorkflowLog, url: string, ctx: AccountContext, status: SiteAccountStatus, who: string): Promise<void> {
  const label = status === 'created' ? 'Account created' : status === 'password_reset' ? 'Account password reset' : 'Logged in to account';
  await log.add('apply', `${label}${who}`, `${url}\n${ctx.mailbox.email}`);
  await saveSiteAccount(db, userId, url, ctx.mailbox.email, status).catch((err: unknown) => log.add('error', 'Could not save the account', err instanceof Error ? err.message : String(err)));
}
