import { describe, expect, it } from 'vitest';
import { createReport } from '../index';
import type { SearchCriteria } from '../../shared/contracts';

const criteria: SearchCriteria = {
  jobTitle: 'Dev', jobTitles: ['Dev'], location: 'London', companies: [], jobTypes: [], seniority: [], sector: '', companyCount: 2, searchProcess: 'ai',
};

describe('workflow report', () => {
  it('counts results, lists companies without jobs and marks unreached jobs', () => {
    const r = createReport(criteria, 1000);
    r.companies([{ name: 'Acme', domain: 'acme.com', careersUrl: '' }, { name: 'Empty', domain: 'empty.io', careersUrl: '' }]);
    r.jobs([{ url: 'https://acme.com/j/1', company: 'Acme', title: 'Dev', location: 'London' }, { url: 'https://acme.com/j/2', company: 'Acme', title: '', location: '' }]);
    r.result('https://acme.com/j/1', 'unsuccessful', 'No CV');
    r.issue('error', 'boom');
    const out = r.build('stopped');
    expect(out.stats).toMatchObject({ companies: 2, companiesWithJobs: 1, jobAdverts: 2, unsuccessful: 1, notProcessed: 1, errors: 1 });
    expect(out.jobs.map((j) => [j.company, j.status])).toEqual([['Acme', 'unsuccessful'], ['Acme', 'not-processed'], ['Empty', 'no-jobs']]);
    expect(out.jobs[0]!.homePage).toBe('https://acme.com');
    expect(out.jobs[1]!.reason).toContain('stopped');
  });
});
