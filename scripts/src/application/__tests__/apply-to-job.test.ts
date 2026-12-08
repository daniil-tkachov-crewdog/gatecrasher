import { describe, expect, it } from 'vitest';
import { applicationAddress, describeAction, parseApplicationEmail, parseFormAnswer, smtpServer } from '../index';

describe('fill the application form', () => {
  it('parses the AI answer for a page', () => {
    const a = parseFormAnswer(
      'Here: {"status":"continue","note":"Contact page","page":"application_form","final":true,"account":"created","actions":[{"type":"fill","id":"e1","value":"Ann"},{"type":"check","id":"e2","value":"false"},{"type":"bogus","id":"e3"},{"type":"open_job","id":""},{"type":"click","id":"e4"}]}',
    );
    expect(a.status).toBe('continue');
    expect(a.page).toBe('application_form');
    expect(a.final).toBe(true);
    expect(a.account).toBe('created');
    expect(a.actions).toEqual([
      { type: 'fill', id: 'e1', value: 'Ann' },
      { type: 'check', id: 'e2', value: false },
      { type: 'open_job' },
      { type: 'click', id: 'e4' },
    ]);
  });

  it('rejects unknown statuses and reads the new ones', () => {
    expect(() => parseFormAnswer('{"status":"maybe","actions":[]}')).toThrow();
    expect(parseFormAnswer('{"status":"account_wall","actions":[]}').status).toBe('account_wall');
    expect(parseFormAnswer('{"status":"apply_by_email","email":"jobs@acme.com"}').email).toBe('jobs@acme.com');
  });

  it('never shows the password in the history', () => {
    const fields = [{ id: 'e1', kind: 'password', label: 'Password', details: 'empty' }];
    expect(describeAction({ type: 'fill', id: 'e1', value: 'secret' }, fields)).toBe('fill "Password" = "••••"');
  });
});

describe('apply by email', () => {
  it('only uses an address written on the advert', () => {
    const page = 'To apply, send your CV to Careers@Acme.com before Friday.';
    expect(applicationAddress('mailto:careers@acme.com?subject=CV', page)).toBe('careers@acme.com');
    expect(applicationAddress('hr@acme.com', page)).toBe('');
    expect(applicationAddress('not an email', page)).toBe('');
  });

  it('parses the AI email', () => {
    expect(parseApplicationEmail('{"subject":" Application ","body":"Dear team, I am applying for the role and attach my CV for you."}').subject).toBe('Application');
    expect(() => parseApplicationEmail('{"subject":"","body":"x"}')).toThrow();
  });

  it('picks the SMTP server', () => {
    const s = { emailApply: true, smtpHost: '', smtpPort: 465 };
    expect(smtpServer(s, 'gmail', 'imap.gmail.com')).toEqual({ host: 'smtp.gmail.com', port: 465 });
    expect(smtpServer(s, 'custom', 'imap.example.org')).toEqual({ host: 'smtp.example.org', port: 465 });
    expect(smtpServer({ ...s, smtpHost: 'mail.example.org', smtpPort: 587 }, 'gmail', 'imap.gmail.com')).toEqual({ host: 'mail.example.org', port: 587 });
  });
});
