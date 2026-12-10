import { describe, expect, it } from 'vitest';
import { PASSWORD_TOKEN, buildAccountContext, generatePassword, parseVerificationAnswer, siteDomain, waitForVerificationEmail, withPassword } from '../index';
import type { WorkflowLog } from '../../pipeline/types';

const mailbox = { host: 'imap.gmail.com', port: 993, email: 'me@mail.com', password: 'app-pass' };
const log: WorkflowLog = { add: async () => undefined, task: async () => ({ end: async () => undefined }) };

describe('create an account', () => {
  it('is off, missing setup, or ready', () => {
    expect(buildAccountContext({ enabled: false, codeWaitSec: 120, email: 'me@mail.com', password: 'x', mailbox }).context).toBeNull();
    expect(buildAccountContext({ enabled: true, codeWaitSec: 120, email: '', password: '', mailbox: null }).missing).toHaveLength(2);
    expect(buildAccountContext({ enabled: true, codeWaitSec: 120, email: 'me@mail.com', password: 'p', mailbox: null }).context?.mailbox).toBeNull();
    const { context } = buildAccountContext({ enabled: true, codeWaitSec: 60, email: 'me@mail.com', password: 'S3cret!', mailbox });
    expect(context?.waitMs).toBe(60_000);
    expect(context?.note).toContain('me@mail.com');
    expect(context?.note).not.toContain('S3cret!');
    expect(withPassword(`${PASSWORD_TOKEN}`, context)).toBe('S3cret!');
    expect(withPassword('plain', context)).toBe('plain');
  });

  it("uses the admin's account note", () => {
    const { context } = buildAccountContext({ enabled: true, codeWaitSec: 60, noteTemplate: 'NOTE {EMAIL} / {PASSWORD}', email: 'me@mail.com', password: 'S3cret!', mailbox });
    expect(context?.note).toBe(`NOTE me@mail.com / ${PASSWORD_TOKEN}`);
  });

  it('generates unique strong passwords', () => {
    const a = generatePassword();
    expect(a).toHaveLength(16);
    expect(a).toMatch(/[a-z]/);
    expect(a).toMatch(/[A-Z]/);
    expect(a).toMatch(/\d/);
    expect(a).toMatch(/[!@#$%*?_-]/);
    expect(generatePassword()).not.toBe(a);
  });

  it('site domain drops www', () => {
    expect(siteDomain('https://www.Jobs.Acme.com/apply')).toBe('jobs.acme.com');
  });

  it('parses the AI answer about verification emails', () => {
    expect(parseVerificationAnswer('ok {"found": true, "email": 1, "code": " 123456 ", "link": "", "instructions": ""}')).toEqual({
      found: true, email: 1, code: '123456', link: '', instructions: '',
    });
  });

  it('waits for the site email, skipping others, and returns its code', async () => {
    const { context } = buildAccountContext({ enabled: true, codeWaitSec: 5, email: 'me@mail.com', password: 'p', mailbox });
    let calls = 0;
    const emails = [
      { id: 'INBOX:1', from: 'news@shop.com', subject: 'Sale', date: Date.now(), text: 'Buy' },
      { id: 'INBOX:2', from: 'no-reply@acme.com', subject: 'Your code', date: Date.now(), text: 'Code 4242' },
    ];
    const res = await waitForVerificationEmail(
      {
        log,
        signal: new AbortController().signal,
        pollMs: 1,
        fetchEmails: async (_c, _s, skip) => (calls++ === 0 ? [emails[0]!] : emails.filter((e) => !skip.has(e.id))),
        ai: async (prompt) => ({
          model: 'm',
          webSearch: false,
          output: prompt.includes('Code 4242') ? '{"found":true,"email":0,"code":"4242","link":"","instructions":""}' : '{"found":false,"email":0,"code":"","link":"","instructions":""}',
        }),
      },
      context!,
      'https://acme.com/signup',
      'a 4-digit code',
      Date.now(),
      '',
    );
    expect(res).toEqual({ code: '4242', link: '', instructions: '', subject: 'Your code' });
    expect(context!.seen.has('INBOX:1')).toBe(true);
  });
});
