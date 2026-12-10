import { describe, expect, it } from 'vitest';
import { ADMIN_STEPS } from '../../shared/contracts';
import { ADMIN_DEFAULTS, cleanBoards, isAdminStep, resolveAdmin, validBoardUrl } from '../index';

describe('resolveAdmin', () => {
  it('returns the defaults for nothing saved, for every step', () => {
    for (const step of ADMIN_STEPS) expect(resolveAdmin(step, null)).toEqual(ADMIN_DEFAULTS[step]());
  });

  it('keeps a step value that is already clean', () => {
    for (const step of ADMIN_STEPS) {
      const d = ADMIN_DEFAULTS[step]();
      expect(resolveAdmin(step, d)).toEqual(d);
    }
  });

  it('never saves an empty prompt and drops unknown keys', () => {
    const r = resolveAdmin('cv', { customise: { prompt: '  ', model: ' gpt-x ', webSearch: 'yes' }, idGeneration: false, extra: 1 });
    expect(r.customise.prompt).toBe(ADMIN_DEFAULTS.cv().customise.prompt);
    expect(r.customise.model).toBe('gpt-x');
    expect(r.customise.webSearch).toBeNull();
    expect(r.idGeneration).toBe(false);
    expect('extra' in r).toBe(false);
  });

  it('clamps numbers', () => {
    expect(resolveAdmin('account', { codeWaitSec: 1 }).codeWaitSec).toBe(30);
    expect(resolveAdmin('form', { maxPages: 1000 }).maxPages).toBe(100);
    expect(resolveAdmin('dbSearch', { maxAgeDays: -5, concurrency: 99 })).toMatchObject({ maxAgeDays: 0, concurrency: 20 });
  });

  it('cleans the Database filter word lists per option', () => {
    const r = resolveAdmin('dbFilter', { match: { sector: true }, seniorityWords: { senior: [' Senior ', 'senior', 'SR'] }, jobTypeWords: { hybrid: 'x' } });
    expect(r.match.sector).toBe(true);
    expect(r.match.jobTitle).toBe(true);
    expect(r.seniorityWords.senior).toEqual(['senior', 'sr']);
    expect(r.seniorityWords.junior).toEqual(ADMIN_DEFAULTS.dbFilter().seniorityWords.junior);
    expect(r.jobTypeWords.hybrid).toEqual(['hybrid']);
  });

  it('keeps the AI default model when none is given', () => {
    expect(resolveAdmin('ai', { model: '' }).model).toBe(ADMIN_DEFAULTS.ai().model);
    expect(resolveAdmin('ai', { model: 'gpt-4o', webSearch: false })).toEqual({ model: 'gpt-4o', webSearch: false });
  });

  it('knows its steps', () => {
    expect(isAdminStep('cv')).toBe(true);
    expect(isAdminStep('filter')).toBe(false);
  });
});

describe('job boards', () => {
  it('needs an http(s) URL with {JOB_TITLE}', () => {
    expect(validBoardUrl('https://www.reed.co.uk/jobs?keywords={JOB_TITLE}&location={LOCATION}')).toBe(true);
    expect(validBoardUrl('https://www.reed.co.uk/jobs')).toBe(false);
    expect(validBoardUrl('ftp://x.com/{JOB_TITLE}')).toBe(false);
    expect(validBoardUrl('not a url {JOB_TITLE}')).toBe(false);
  });

  it('drops bad rows and keeps ids unique', () => {
    const boards = cleanBoards(
      [
        { name: 'Board', searchUrl: 'https://a.com/?q={JOB_TITLE}' },
        { name: 'Board', searchUrl: 'https://b.com/?q={JOB_TITLE}', maxPages: 99, enabled: false },
        { name: '', searchUrl: 'https://c.com/?q={JOB_TITLE}' },
        { name: 'No title', searchUrl: 'https://d.com/' },
      ],
      [],
    );
    expect(boards.map((b) => b.id)).toEqual(['board', 'board-2']);
    expect(boards[1]).toMatchObject({ enabled: false, maxPages: 25, applyOnBoard: true, needsLogin: false });
  });
});
