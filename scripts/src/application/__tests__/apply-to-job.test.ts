import { describe, expect, it } from 'vitest';
import { applicationAddress, describeAction, formBlockers, resolveActionId, judgeConfirmation, parseApplicationEmail, parseFormAnswer, smtpServer } from '../index';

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

  it('never lets the AI mark the application as sent', () => {
    const a = parseFormAnswer('{"status":"submitted","note":"Submitted the application","actions":[{"type":"click","id":"e36"}]}');
    expect(a.status).toBe('continue');
    expect(a.claimedSent).toBe(true);
    expect(a.actions).toEqual([{ type: 'click', id: 'e36' }]);
  });

  it('confirms only a new thank-you text or a move to a confirmation URL', () => {
    const form = { url: 'https://acme.com/jobs/1#apply', text: 'Senior Designer. Apply now. Send Application' };
    expect(judgeConfirmation(form, form).confirmed).toBe(false);
    expect(judgeConfirmation(form, { ...form, text: 'Please fill in the required fields' }).confirmed).toBe(false);
    expect(judgeConfirmation(form, { ...form, text: 'Thank you for applying! We will be in touch.' }).confirmed).toBe(true);
    expect(judgeConfirmation(form, { ...form, text: 'Your application has been submitted.' }).confirmed).toBe(true);
    expect(judgeConfirmation(form, { url: 'https://acme.com/jobs/1/thank-you', text: 'Great' }).confirmed).toBe(true);
    expect(judgeConfirmation(form, { url: 'https://acme.com/jobs/customer-success-manager', text: '' }).confirmed).toBe(false);
    // Already on the page before the click: not proof.
    const faq = { ...form, text: 'FAQ: after your application has been received we reply in 2 weeks' };
    expect(judgeConfirmation(faq, faq).confirmed).toBe(false);
  });

  it('lists what still blocks the form', () => {
    const b = formBlockers([
      { id: 'e1', kind: 'text', label: 'First name', details: 'required, empty' },
      { id: 'e2', kind: 'text', label: 'Last name', details: 'required, value "Tkachov"' },
      { id: 'e3', kind: 'checkbox', label: 'I accept the privacy policy', details: 'required, unchecked' },
      { id: 'e4', kind: 'file', label: 'Attach resume', details: 'required, no file' },
      { id: 'e5', kind: 'email', label: 'Email', details: 'value "x", INVALID' },
      { id: 'e6', kind: 'radio', label: 'Yes', details: 'required, checked, group auth' },
      { id: 'e7', kind: 'radio', label: 'No', details: 'required, unchecked, group auth' },
      { id: 'e8', kind: 'button', label: 'Send', details: '' },
    ]);
    expect(b).toHaveLength(4);
    expect(b.join('\n')).toContain('e1');
    expect(b.join('\n')).toContain('e3');
    expect(b.join('\n')).toContain('e4');
    expect(b.join('\n')).toContain('e5');
  });

  it('maps a made-up field id to the real field', () => {
    const fields = [
      { id: 'e1', kind: 'text', label: 'Full name', details: 'required, empty' },
      { id: 'e2', kind: 'file', label: 'Resume/CV', details: 'no file' },
      { id: 'e3', kind: 'button', label: 'Submit application', details: '' },
    ];
    expect(resolveActionId({ type: 'fill', id: 'full_name', value: 'Ann' }, fields)).toEqual({ type: 'fill', id: 'e1', value: 'Ann' });
    expect(resolveActionId({ type: 'upload_cv', id: 'cv_upload' }, fields)).toEqual({ type: 'upload_cv', id: 'e2' });
    expect(resolveActionId({ type: 'click', id: 'submit' }, fields)).toEqual({ type: 'click', id: 'e3' });
    expect(resolveActionId({ type: 'fill', id: 'e1', value: 'x' }, fields)).toEqual({ type: 'fill', id: 'e1', value: 'x' });
    expect(resolveActionId({ type: 'fill', id: 'company', value: 'x' }, fields)).toEqual({ type: 'fill', id: 'company', value: 'x' });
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
