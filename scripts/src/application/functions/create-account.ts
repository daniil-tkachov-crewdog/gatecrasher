// Step 4 "Create an account" (Application stage): runs only when a website puts a sign-up / log-in wall in front of
// the application form; otherwise it is skipped. Ported from Job Spammer core/workflow/steps/createAccount.ts +
// core/account/accountStore.ts.
// - Signs up with the user's account email (Settings → Applications, or the Email Connector address) and their fixed
//   password, or a unique password the app makes for each website. The AI only ever sees a placeholder; the app types the real one.
// - An account already saved for the website is reused (its saved password).
// - Account already exists → the AI resets the password through "Forgot password", then carries on.
// - Verification email → see wait-for-verification-email.ts (needs the Email Connector).
// - Every account created or used is saved, with its password encrypted, to Account → Storage → Accounts.
import { randomInt } from 'node:crypto';
import type { Db } from '../../shared/db';
import { fillTemplate } from '../../shared/template';
import { CREATE_ACCOUNT_NOTE_TEMPLATE, type SiteAccountStatus } from '../../shared/contracts';
import type { MailboxCredentials } from '../../email/types';
import type { WorkflowLog } from '../../pipeline/types';

/** Written by the AI into password fields; replaced with the real password when typed. */
export const PASSWORD_TOKEN = '{{ACCOUNT_PASSWORD}}';

export interface AccountContext {
  /** Email the account is made with. */
  email: string;
  /** Password of this account. Never sent to the AI. */
  password: string;
  /** Mailbox read for verification emails (Email Connector), null if none is connected. */
  mailbox: MailboxCredentials | null;
  /** How long to wait for a verification email. */
  waitMs: number;
  /** Added to the "Fill the application form" prompt. */
  note: string;
  /** Email ids already used or judged not to be from the site. */
  seen: Set<string>;
}

export interface AccountContextInput {
  enabled: boolean;
  codeWaitSec: number;
  /** Admin "Create an account" note ({EMAIL}, {PASSWORD}); default = CREATE_ACCOUNT_NOTE_TEMPLATE. */
  noteTemplate?: string;
  /** Account email ('' = none). */
  email: string;
  /** Password for this website ('' if none). */
  password: string;
  mailbox: MailboxCredentials | null;
}

/** The account context if the step is on and ready; `missing` lists why not when it is on but cannot run. */
export function buildAccountContext(input: AccountContextInput): { context: AccountContext | null; missing: string[] } {
  if (!input.enabled) return { context: null, missing: [] };
  const missing = [
    !input.email ? 'no account email set in Settings → Applications (and no Email Connector)' : '',
    !input.password ? 'no account password set in Settings → Applications' : '',
  ].filter(Boolean);
  if (missing.length) return { context: null, missing };
  return {
    context: {
      email: input.email,
      password: input.password,
      mailbox: input.mailbox,
      waitMs: input.codeWaitSec * 1000,
      note: fillTemplate(input.noteTemplate || CREATE_ACCOUNT_NOTE_TEMPLATE, { EMAIL: input.email, PASSWORD: PASSWORD_TOKEN }),
      seen: new Set(),
    },
    missing: [],
  };
}

/** Replaces the password placeholder with the real password. */
export const withPassword = (value: string, ctx: AccountContext | null): string =>
  ctx && value.includes(PASSWORD_TOKEN) ? value.split(PASSWORD_TOKEN).join(ctx.password) : value;

const LOWER = 'abcdefghjkmnpqrstuvwxyz';
const UPPER = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%*?-_';

/** A unique strong password most websites accept: 16 characters with upper and lower case, digits and a symbol. */
export function generatePassword(length = 16): string {
  const pick = (set: string) => set[randomInt(set.length)]!;
  const all = LOWER + UPPER + DIGITS + SYMBOLS;
  const chars = [pick(LOWER), pick(UPPER), pick(DIGITS), pick(SYMBOLS), ...Array.from({ length: Math.max(0, length - 4) }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join('');
}

/** Website domain of a page, e.g. careers.company.com. */
export function siteDomain(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** The saved account of the website at `url` for `email`: its encrypted password ('' if none), or null. Never throws. */
export async function findSiteAccount(db: Db, userId: string, url: string, email: string): Promise<{ passwordCipher: string } | null> {
  const { data, error } = await db
    .from('website_accounts')
    .select('password_ciphertext')
    .eq('user_id', userId)
    .eq('website_domain', siteDomain(url))
    .eq('login_email', email)
    .maybeSingle();
  if (error || !data) return null;
  return { passwordCipher: (data as { password_ciphertext?: string | null }).password_ciphertext ?? '' };
}

/** Adds or updates the account of the website at `url` (one per domain + email). Throws on failure. */
export async function saveSiteAccount(db: Db, userId: string, url: string, email: string, status: SiteAccountStatus, passwordCipher?: string): Promise<void> {
  const { error } = await db.from('website_accounts').upsert(
    {
      user_id: userId,
      website_domain: siteDomain(url),
      login_url: url,
      login_email: email,
      last_status: status,
      last_used_at: new Date().toISOString(),
      ...(passwordCipher ? { password_ciphertext: passwordCipher } : {}),
    },
    { onConflict: 'user_id,website_domain,login_email' },
  );
  if (error) throw new Error(error.message);
}

/** Logs the account step and saves it (password encrypted) to Account → Storage → Accounts. Never throws. */
export async function recordAccount(
  db: Db,
  userId: string,
  log: WorkflowLog,
  url: string,
  ctx: AccountContext,
  status: SiteAccountStatus,
  who: string,
  encrypt: (plain: string) => string,
): Promise<void> {
  const label = status === 'created' ? 'Account created' : status === 'password_reset' ? 'Account password reset' : 'Logged in to account';
  await log.add('apply', `${label}${who}`, `${url}\n${ctx.email}`);
  try {
    await saveSiteAccount(db, userId, url, ctx.email, status, encrypt(ctx.password));
  } catch (err) {
    await log.add('error', 'Could not save the account', err instanceof Error ? err.message : String(err));
  }
}
