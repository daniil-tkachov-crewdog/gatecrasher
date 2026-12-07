import type { ImapErrorInfo } from '../types';

/** Turns an imapflow / socket error into a status + readable message. */
export function describeImapError(err: unknown): ImapErrorInfo {
  const e = err as { authenticationFailed?: boolean; responseText?: string; code?: string; message?: string };
  if (e?.authenticationFailed) {
    return { status: 'invalid', text: `Sign-in rejected${e.responseText ? `: ${e.responseText}` : ''} — check the email and app password` };
  }
  if (e?.code === 'ENOTFOUND' || e?.code === 'ECONNREFUSED' || e?.code === 'ETIMEDOUT') {
    return { status: 'unverified', text: `Could not reach the mail server (${e.code})` };
  }
  return { status: 'unverified', text: e?.responseText || e?.message || String(err) };
}
