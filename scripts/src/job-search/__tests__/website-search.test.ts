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

import { advertTitle, normaliseUrl, parseChoice, removalMatcher, renderPage } from '../functions/website-search';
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
    expect(v.navigate.prompt).toContain('{PAGE}');
    expect(v.maxSteps).toBe(20);
    expect(v.navigate.model).toBe('gpt-5-nano');
    expect(v.useSearchField).toBe(true);
    expect(v.removalWords).toEqual(['privacy']);
  });
});

describe('renderPage', () => {
  it('writes links and buttons out, keeps unclickable ones as text', () => {
    const page = {
      text: '# Careers\n- \u27E61\u27E7 London\n\u27E62\u27E7 \u27E63\u27E7',
      elements: [
        { id: 1, text: 'Read more', href: 'https://a.com/p/83721' },
        { id: 2, text: 'Load more', href: '' },
        { id: 3, text: 'Twitter', href: 'https://twitter.com/a' },
      ],
    };
    const out = renderPage(page, (e) => (e.id === 3 ? 'no' : 'yes'), 'https://a.com/careers');
    expect(out).toBe('# Careers\n- [1] Read more → /p/83721 London\n[2] Load more Twitter');
  });
});

describe('advertTitle', () => {
  it('uses the nearest heading for a generic link text', () => {
    const text = '# Open roles\n### Accountant\n\u27E61\u27E7\n### Web designer\nLondon\n\u27E62\u27E7';
    expect(advertTitle(text, { id: 2, text: 'Read more' })).toBe('Web designer');
    expect(advertTitle(text, { id: 1, text: 'Senior Accountant' })).toBe('Senior Accountant');
  });
});
