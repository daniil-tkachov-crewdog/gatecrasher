import type { EmailMessage, MailboxCredentials } from '../types';
import { closeImap, formatFrom, openImap } from './imap-client';

/** Connects, reads the newest `count` inbox messages (headers only), newest first, logs out. Throws on failure. */
export async function fetchInbox(creds: MailboxCredentials, count = 25): Promise<EmailMessage[]> {
  const c = await openImap(creds);
  try {
    const lock = await c.getMailboxLock('INBOX');
    try {
      const total = c.mailbox ? c.mailbox.exists : 0;
      if (!total) return [];
      const out: EmailMessage[] = [];
      for await (const m of c.fetch(`${Math.max(1, total - count + 1)}:*`, { uid: true, envelope: true, internalDate: true })) {
        out.push({
          uid: m.uid,
          from: formatFrom(m.envelope?.from?.[0]),
          subject: m.envelope?.subject ?? '(no subject)',
          date: new Date(m.envelope?.date ?? m.internalDate ?? 0).getTime(),
        });
      }
      return out.sort((a, b) => b.date - a.date);
    } finally {
      lock.release();
    }
  } finally {
    await closeImap(c);
  }
}
