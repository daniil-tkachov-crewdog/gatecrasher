import type { MessageStructureObject } from 'imapflow';
import type { EmailWithText, MailboxCredentials } from '../types';
import { htmlToText } from './html-to-text';
import { closeImap, formatFrom, openImap } from './imap-client';

const MAX_BODY_BYTES = 300_000;
const NEW_MAIL_SCAN = 20;

/** The text/plain part (or else text/html) of a message, skipping attachments. */
function textPart(node: MessageStructureObject | undefined, type: string): MessageStructureObject | null {
  if (!node) return null;
  if (node.type === type && node.disposition !== 'attachment') return node;
  for (const c of node.childNodes ?? []) {
    const r = textPart(c, type);
    if (r) return r;
  }
  return null;
}

async function streamText(stream: NodeJS.ReadableStream): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(typeof c === 'string' ? Buffer.from(c) : (c as Buffer));
  return Buffer.concat(chunks).toString('utf-8');
}

/** Emails received at or after `since` (epoch ms) in the inbox and spam folder, newest first, minus the ids in `skip`. */
export async function fetchNewEmails(creds: MailboxCredentials, since: number, skip: Set<string> = new Set()): Promise<EmailWithText[]> {
  const c = await openImap(creds);
  try {
    const boxes = ['INBOX'];
    const junk = (await c.list().catch(() => [])).find((b) => b.specialUse === '\\Junk');
    if (junk) boxes.push(junk.path);
    const out: EmailWithText[] = [];
    for (const box of boxes) {
      const lock = await c.getMailboxLock(box);
      try {
        // IMAP SINCE is day-based: search from the day before, then filter by the exact receive time.
        const uids = await c.search({ since: new Date(since - 86_400_000) }, { uid: true });
        if (!uids || !uids.length) continue;
        const metas: { uid: number; from: string; subject: string; date: number; structure: MessageStructureObject | undefined }[] = [];
        for await (const m of c.fetch(uids.slice(-NEW_MAIL_SCAN).join(','), { uid: true, envelope: true, internalDate: true, bodyStructure: true }, { uid: true })) {
          const date = new Date(m.internalDate ?? m.envelope?.date ?? 0).getTime();
          if (date < since || skip.has(`${box}:${m.uid}`)) continue;
          metas.push({ uid: m.uid, from: formatFrom(m.envelope?.from?.[0]), subject: m.envelope?.subject ?? '(no subject)', date, structure: m.bodyStructure });
        }
        for (const m of metas) {
          const plain = textPart(m.structure, 'text/plain');
          const part = plain ?? textPart(m.structure, 'text/html');
          let text = '';
          if (part) {
            const d = await c.download(String(m.uid), part.part ?? '1', { uid: true, maxBytes: MAX_BODY_BYTES }).catch(() => null);
            if (d?.content) text = await streamText(d.content);
            if (!plain || /<html|<body|<a\s/i.test(text)) text = htmlToText(text);
          }
          out.push({ id: `${box}:${m.uid}`, from: m.from, subject: m.subject, date: m.date, text });
        }
      } finally {
        lock.release();
      }
    }
    return out.sort((a, b) => b.date - a.date);
  } finally {
    await closeImap(c);
  }
}
