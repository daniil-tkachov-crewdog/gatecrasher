// Step 6 "Apply" by email: used only when the job advert asks candidates to email their CV. The AI writes a short
// cover letter email; the app sends it with the CV attached from the user's own mailbox (Email Connector, SMTP with
// the same app password) — so the employer gets it from the candidate's address.
import { basename } from 'node:path';
import { createTransport } from 'nodemailer';
import { EMAIL_PROVIDERS, type ApplySettings, type EmailProvider } from '../../shared/contracts';
import type { JsonFormat } from '../../shared/ai';
import type { MailboxCredentials } from '../../email/types';
import { extractJson } from '../../job-search/functions/page-utils';

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

export const COVER_LETTER_FORMAT: JsonFormat = {
  name: 'application_email',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['subject', 'body'],
    properties: { subject: { type: 'string' }, body: { type: 'string' } },
  },
};

/** The address the advert gave, if it is a real address written on the page; '' otherwise (the AI may not invent one). */
export function applicationAddress(raw: string, pageText: string): string {
  const to = raw.trim().replace(/^mailto:/i, '').split('?')[0]!.trim();
  return EMAIL_RE.test(to) && pageText.toLowerCase().includes(to.toLowerCase()) ? to : '';
}

/** The AI's application email. Throws if it is not usable. */
export function parseApplicationEmail(output: string): { subject: string; body: string } {
  const d = extractJson(output) as Record<string, unknown>;
  const subject = typeof d.subject === 'string' ? d.subject.trim() : '';
  const body = typeof d.body === 'string' ? d.body.trim() : '';
  if (!subject || body.length < 40) throw new Error('The AI did not write a usable email');
  return { subject: subject.slice(0, 200), body };
}

/** SMTP server: the Apply step setting, else the Email Connector provider's, else the IMAP host with imap. → smtp. */
export function smtpServer(settings: ApplySettings, provider: EmailProvider, imapHost: string): { host: string; port: number } {
  if (settings.smtpHost) return { host: settings.smtpHost, port: settings.smtpPort };
  const p = EMAIL_PROVIDERS.find((o) => o.value === provider);
  if (p?.smtpHost) return { host: p.smtpHost, port: p.smtpPort };
  return { host: imapHost.replace(/^imap\./i, 'smtp.'), port: settings.smtpPort };
}

export interface ApplicationEmail {
  to: string;
  subject: string;
  body: string;
  /** CV PDF on disk. */
  cvPath: string;
  /** Sender's name shown to the employer. */
  fromName: string;
}

/** Sends the application from the user's mailbox. Returns the SMTP message id. Throws with the server's message. */
export async function sendEmailApplication(mailbox: MailboxCredentials, server: { host: string; port: number }, mail: ApplicationEmail): Promise<string> {
  const transport = createTransport({
    host: server.host,
    port: server.port,
    secure: server.port === 465,
    auth: { user: mailbox.email, pass: mailbox.password },
    connectionTimeout: 20_000,
    greetingTimeout: 20_000,
    socketTimeout: 60_000,
  });
  try {
    const info = await transport.sendMail({
      from: mail.fromName ? { name: mail.fromName, address: mailbox.email } : mailbox.email,
      to: mail.to,
      subject: mail.subject,
      text: mail.body,
      attachments: [{ filename: basename(mail.cvPath), path: mail.cvPath, contentType: 'application/pdf' }],
    });
    return String(info.messageId ?? '');
  } finally {
    transport.close();
  }
}
