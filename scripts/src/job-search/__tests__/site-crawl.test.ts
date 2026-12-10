import { describe, expect, it } from 'vitest';
import { jobPlatformScope } from '../functions/site-crawl';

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
