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
