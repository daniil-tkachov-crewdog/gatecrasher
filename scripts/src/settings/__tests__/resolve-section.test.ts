import { describe, expect, it } from 'vitest';
import { DEFAULTS, resolveSection } from '../index';

describe('resolveSection', () => {
  it('returns defaults for nothing saved', () => {
    expect(resolveSection('filter', null)).toEqual(DEFAULTS.filter);
    expect(resolveSection('entry_data', undefined)).toEqual(DEFAULTS.entry_data);
  });

  it('merges saved values and drops unknown keys', () => {
    const r = resolveSection('entry_data', { location: false, hacker: true });
    expect(r.location).toBe(false);
    expect(r.jobTitle).toBe(true);
    expect('hacker' in r).toBe(false);
  });

  it('falls back on wrong types and clamps numbers', () => {
    const r = resolveSection('filter', { maxUrls: '9', concurrency: 0, aiCheck: { prompt: 5, model: 'gpt-x' } });
    expect(r.maxUrls).toBe(DEFAULTS.filter.maxUrls);
    expect(r.concurrency).toBe(1);
    expect(r.aiCheck.model).toBe('gpt-x');
    expect(r.aiCheck.prompt).toBe(DEFAULTS.filter.aiCheck.prompt);
    expect(resolveSection('create_account', { codeWaitSec: 5 }).codeWaitSec).toBe(30);
    expect(resolveSection('create_account', { codeWaitSec: 5000 }).codeWaitSec).toBe(900);
  });

  it('only allows company-website job sources', () => {
    expect(resolveSection('job_source', { source: 'job-boards' }).source).toBe('companies');
    expect(resolveSection('job_source', { source: 'agencies' }).source).toBe('agencies');
  });

  it('keeps per-step AI options, null web search = connector default', () => {
    const r = resolveSection('ai_options', { verifyJobsPrompt: { model: 'm', webSearch: true } });
    expect(r.verifyJobsPrompt).toEqual({ model: 'm', webSearch: true });
    expect(r.searchQuery).toEqual({ model: '', webSearch: null });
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
