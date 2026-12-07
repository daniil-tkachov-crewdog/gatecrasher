// Contracts of the email module: IMAP mailbox access for the Email Connector and "Create an account".
import type { EmailConnectionStatus, EmailMessage, EmailProvider } from '../shared/contracts';
export type { EmailMessage, EmailProvider };

export interface MailboxCredentials {
  host: string;
  port: number;
  email: string;
  password: string;
}

/** An email with its text, read for "Create an account" (verification codes / links). */
export interface EmailWithText {
  /** "<mailbox>:<uid>", unique across the folders read. */
  id: string;
  from: string;
  subject: string;
  date: number;
  /** Body as plain text; links kept as "text [url]". */
  text: string;
}

export interface ImapErrorInfo {
  status: Extract<EmailConnectionStatus, 'invalid' | 'unverified'>;
  text: string;
}
