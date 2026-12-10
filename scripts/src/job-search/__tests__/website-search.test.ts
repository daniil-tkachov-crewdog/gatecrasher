import { describe, expect, it } from 'vitest';
import { jobPlatformScope } from '../functions/website-search';

describe('jobPlatformScope', () => {
  const scope = (u: string) => jobPlatformScope(new URL(u));
  it('shared job hosts are scoped to the company path', () => {
    expect(scope('https://boards.greenhouse.io/Acme/jobs/123')).toBe('boards.greenhouse.io/acme');
    expect(scope('https://jobs.lever.co/acme')).toBe('jobs.lever.co/acme');
    expect(scope('https://boards.greenhouse.io/')).toBeNull();
  });
  it('company subdomains on job platforms are scoped to the host', () => {
    expect(scope('https://acme.wd3.myworkdayjobs.com/en-US/Careers')).toBe('acme.wd3.myworkdayjobs.com');
    expect(scope('https://acme.recruitee.com/o/designer')).toBe('acme.recruitee.com');
  });
  it('other websites are not job platforms', () => {
    expect(scope('https://www.facebook.com/acme')).toBeNull();
    expect(scope('https://acme.com/careers')).toBeNull();
  });
});

import { normaliseUrl, parseChoice, removalMatcher } from '../functions/website-search';
import { resolveAdmin } from '../../settings/functions/resolve-admin';

describe('website search helpers', () => {
  it('parses the AI choice and ignores junk', () => {
    expect(parseChoice('{"pageIsAdvert":false,"adverts":[2,"x"],"next":[1],"done":false,"note":"careers"}')).toEqual({ pageIsAdvert: false, adverts: [2], next: [1], done: false, note: 'careers' });
    expect(() => parseChoice('nonsense')).toThrow();
  });
  it('removal words match the link path', () => {
    const removed = removalMatcher(['privacy']);
    expect(removed(normaliseUrl('/privacy-policy', 'https://a.com')!)).toBe(true);
    expect(removed(normaliseUrl('/careers', 'https://a.com')!)).toBe(false);
  });
  it('old saved settings get the website search defaults, web search off', () => {
    const v = resolveAdmin('webSearch', { companiesPrompt: 'x', removalWords: ['privacy'] });
    expect(v.navigate.webSearch).toBe(false);
    expect(v.navigate.prompt).toContain('{LINKS}');
    expect(v.maxSteps).toBe(15);
    expect(v.useSearchField).toBe(true);
    expect(v.removalWords).toEqual(['privacy']);
  });
});
