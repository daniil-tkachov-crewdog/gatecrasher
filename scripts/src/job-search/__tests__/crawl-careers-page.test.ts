import { describe, expect, it } from 'vitest';
import { cleanLinks, dedupeKey, hrefsInHtml } from '../index';

describe('career page link helpers', () => {
  it('reads hrefs in any quoting', () => {
    expect(hrefsInHtml(`<a href="/a">x</a><a class=y href='/b'>y</a><a href=/c>z</a>`)).toEqual(['/a', '/b', '/c']);
  });
  it('makes links absolute, drops assets, fragments, self links and non-http', () => {
    const links = cleanLinks(['/jobs/1#top', '/jobs/1', '/logo.png', 'mailto:x@y.z', '#', '/careers', 'https://acme.workday.com/x?a=1&amp;b=2'], 'https://acme.com/careers');
    expect(links).toEqual(['https://acme.com/jobs/1', 'https://acme.workday.com/x?a=1&b=2']);
  });
  it('dedupe key ignores www, fragment and trailing slash', () => {
    expect(dedupeKey('https://www.Acme.com/jobs/#x')).toBe(dedupeKey('https://acme.com/jobs'));
  });
});
