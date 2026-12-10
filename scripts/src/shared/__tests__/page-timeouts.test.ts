import { describe, expect, it } from 'vitest';
import { isPageTimeout, withTimeout } from '../page-timeouts';

describe('page time limits', () => {
  it('gives up on a page call that never answers', async () => {
    const err = await withTimeout(new Promise(() => undefined), 50, 'Read the page').catch((e) => e);
    expect(isPageTimeout(err)).toBe(true);
    expect(String(err.message)).toContain('Read the page');
  });

  it('passes results and errors through when in time', async () => {
    expect(await withTimeout(Promise.resolve(7), 1000, 'x')).toBe(7);
    const err = await withTimeout(Promise.reject(new Error('boom')), 1000, 'x').catch((e) => e);
    expect(isPageTimeout(err)).toBe(false);
    expect(err.message).toBe('boom');
  });
});
