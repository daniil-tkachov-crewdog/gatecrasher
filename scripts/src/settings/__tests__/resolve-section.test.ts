import { describe, expect, it } from 'vitest';
import { DEFAULTS, resolveSection } from '../index';

describe('resolveSection', () => {
  it('returns defaults for nothing saved', () => {
    expect(resolveSection('pdf_cv', null)).toEqual(DEFAULTS.pdf_cv);
    expect(resolveSection('create_account', undefined)).toEqual(DEFAULTS.create_account);
  });

  it('drops unknown keys and old admin-only fields', () => {
    const r = resolveSection('create_account', { email: ' me@x.com ', enabled: false, codeWaitSec: 5, hacker: true });
    expect(r).toEqual({ email: 'me@x.com', generatePassword: false });
    expect(resolveSection('pdf_cv', { idGeneration: false, retention: '7d' })).toEqual({ retention: '7d' });
    expect(resolveSection('apply', { emailApply: false, smtpHost: 'smtp.x.com', smtpPort: 0 })).toEqual({ smtpHost: 'smtp.x.com', smtpPort: 1 });
  });

  it('allows companies, agencies and job boards as job sources', () => {
    expect(resolveSection('job_source', { source: 'job-boards' }).source).toBe('companies');
    expect(resolveSection('job_source', { source: 'agencies' }).source).toBe('agencies');
    expect(resolveSection('job_source', { source: 'boards' }).source).toBe('boards');
  });

  it('turns the removed Scripted search process into Web search', () => {
    expect(resolveSection('dashboard', { searchProcess: 'scripted' }).searchProcess).toBe('ai');
    expect(resolveSection('dashboard', { searchProcess: 'database' }).searchProcess).toBe('database');
  });

  it('keeps only known personal info fields as text', () => {
    const r = resolveSection('personal_info', { gender: 'Female', age: 30, extra: 'x' });
    expect(r.gender).toBe('Female');
    expect(r.age).toBe('');
    expect('extra' in r).toBe(false);
  });
});

describe('resolveSection cv_profile', () => {
  it('always has one experience block and clean skills', () => {
    const r = resolveSection('cv_profile', { name: 'Jane', experience: [], skills: ['TS', '', 5, ' Go '] });
    expect(r.experience).toHaveLength(1);
    expect(r.skills).toEqual(['TS', 'Go']);
    expect(r.careerChangeMode).toBe(true);
  });
});
