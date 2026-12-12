import { describe, expect, it } from 'vitest';
import { phoneRule } from '../functions/apply-to-job';

describe('phoneRule', () => {
  it('turns a UK national number into +44 and the number without the leading 0', () => {
    const r = phoneRule('07555 872910');
    expect(r).toContain('+447555872910');
    expect(r).toContain('number without it: 7555872910');
  });
  it('keeps an international number', () => {
    expect(phoneRule('+1 415 555 0100')).toContain('+14155550100');
  });
  it('is empty with no phone', () => {
    expect(phoneRule('')).toBe('');
  });
});

import { confirmationTexts } from '../functions/confirmation';
import { appliedKey, sameJobKey } from '../functions/applied-store';

describe('confirmation and applied-store', () => {
  it('reads Ashby "You’re all set - we’ve got your application" as a confirmation', () => {
    expect(confirmationTexts('Success\nYou’re all set - we’ve got your application. We’ll take a look.').length).toBeGreaterThan(0);
  });
  it('keys adverts without #fragment or trailing slash', () => {
    expect(appliedKey('https://a.com/jobs/1/#apply')).toBe('https://a.com/jobs/1');
  });
  it('treats the same company and title as the same job', () => {
    expect(sameJobKey({ company: 'Trading 212', title: 'Senior Frontend Engineer' })).toBe(sameJobKey({ company: 'trading 212', title: 'Senior  Frontend Engineer ' }));
  });
});
