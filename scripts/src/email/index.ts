// Public API of the email module (IMAP). Import only from here.
export { resolveImapServer } from './functions/resolve-imap-server';
export { describeImapError } from './functions/describe-imap-error';
export { htmlToText } from './functions/html-to-text';
export { fetchInbox } from './functions/fetch-inbox';
export { fetchNewEmails } from './functions/fetch-new-emails';
export type * from './types';
