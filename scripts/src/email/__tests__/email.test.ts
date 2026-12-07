import { describe, expect, it } from 'vitest';
import { describeImapError, htmlToText, resolveImapServer } from '../index';

describe('resolveImapServer', () => {
  it('uses the provider server, or the typed one for custom', () => {
    expect(resolveImapServer('gmail', 'x', 1)).toEqual({ host: 'imap.gmail.com', port: 993 });
    expect(resolveImapServer('custom', ' mail.me.com ', 0)).toEqual({ host: 'mail.me.com', port: 993 });
  });
});

describe('describeImapError', () => {
  it('maps auth and network errors', () => {
    expect(describeImapError({ authenticationFailed: true }).status).toBe('invalid');
    expect(describeImapError({ code: 'ENOTFOUND' }).text).toBe('Could not reach the mail server (ENOTFOUND)');
  });
});

describe('htmlToText', () => {
  it('keeps links and decodes entities', () => {
    expect(htmlToText('<p>Code: <b>123</b></p><a href="https://x.com/v">Verify &amp; go</a>')).toBe('Code: 123\nVerify & go [https://x.com/v]');
  });
});
