import { describe, expect, it } from 'vitest';
import { duplicateIds, normalizeInput, splitDuplicates } from '../index';

describe('database entries', () => {
  it('normalises input and rejects job boards / bad urls', () => {
    expect(normalizeInput({ type: 'companies', name: ' Acme ', domain: 'https://www.acme.com/x', careersUrl: 'acme.com/careers' })).toEqual({
      type: 'companies', name: 'Acme', domain: 'acme.com', careersUrl: 'https://acme.com/careers',
    });
    expect(normalizeInput({ type: 'job-boards', name: 'X', domain: 'x.com', careersUrl: 'x.com/jobs' })).toBeNull();
    expect(normalizeInput({ type: 'agencies', name: 'X', domain: 'nodot', careersUrl: 'x.com/jobs' })).toBeNull();
  });

  it('finds duplicates by name + website + career page', () => {
    const a = { type: 'companies' as const, name: 'Acme', domain: 'acme.com', careersUrl: 'https://acme.com/careers' };
    const { fresh, skipped } = splitDuplicates([{ ...a, name: 'ACME ' }], [a, { ...a, name: 'Other' }, { ...a, name: 'Other' }]);
    expect(fresh.map((f) => f.name)).toEqual(['Other']);
    expect(skipped).toHaveLength(2);
    expect(duplicateIds([{ id: '2', addedAt: 2, ...a }, { id: '1', addedAt: 1, ...a, careersUrl: 'https://www.acme.com/careers/' }])).toEqual(['2']);
  });
});
