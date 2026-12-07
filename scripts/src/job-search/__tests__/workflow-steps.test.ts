import { describe, expect, it } from 'vitest';
import { dropBanned, getEntryData, judgePage, parseCompanies, parseJobs, parseTitles, parseUrls, titleMatcher } from '../index';
import { DEFAULTS } from '../../settings/defaults';
import type { SearchCriteria } from '../../shared/contracts';

const criteria: SearchCriteria = {
  jobTitle: 'Frontend Developer', jobTitles: ['Frontend Developer'], location: 'London, UK', companies: [], jobTypes: ['full-time'],
  seniority: ['senior'], sector: '', companyCount: 10, searchProcess: 'ai',
};

describe('workflow steps', () => {
  it('entry data: unused / empty fields become "any" and drop out of lists', () => {
    const { values, lists } = getEntryData(criteria, { ...DEFAULTS.entry_data, seniority: false });
    expect(values.JOB_TITLE).toBe('Frontend Developer');
    expect(values.SENIORITY).toBe('any');
    expect(values.COMPANIES).toBe('any');
    expect(lists.SENIORITY).toEqual([]);
    expect(lists.LOCATION).toEqual(['London, UK']);
  });

  it('parses companies from a fenced AI answer, cleans domains and off-domain careers urls, drops banned sites', () => {
    const out = '```json\n{"companies":[{"name":"Acme","domain":"https://www.Acme.com/","careersUrl":"https://jobs.acme.com/x"},' +
      '{"name":"Acme 2","domain":"acme.com","careersUrl":""},{"name":"Board","domain":"indeed.com","careersUrl":""},{"name":"X","domain":"xyz.io","careersUrl":"https://other.com/jobs"}]}\n```';
    const list = parseCompanies(out);
    expect(list).toEqual([
      { name: 'Acme', domain: 'acme.com', careersUrl: 'https://jobs.acme.com/x' },
      { name: 'Board', domain: 'indeed.com', careersUrl: '' },
      { name: 'X', domain: 'xyz.io', careersUrl: '' },
    ]);
    expect(dropBanned(list).kept.map((c) => c.name)).toEqual(['Acme', 'X']);
  });

  it('accepts only sent urls from verify answers', () => {
    const jobs = parseJobs('{"jobs":[{"url":"https://a.com/1","title":"Dev","location":"London"},{"url":"https://evil.com","title":"x","location":""}]}', new Set(['https://a.com/1']));
    expect(jobs).toEqual([{ url: 'https://a.com/1', title: 'Dev', location: 'London' }]);
    expect(parseUrls('Here: ["https://a.com/1", "nope", "https://a.com/1"]')).toEqual(['https://a.com/1']);
  });

  it('title matcher needs every meaningful word', () => {
    expect(titleMatcher('Frontend Developer')('Senior Frontend Developer (React)')).toBe(7);
    expect(titleMatcher('Frontend Developer')('Backend Developer')).toBe(-1);
  });

  it('judges database pages by title, location, seniority and job type', () => {
    const lists = getEntryData(criteria, DEFAULTS.entry_data).lists;
    const page = (h1: string, body: string) => `<html><head><title>${h1}</title></head><body><h1>${h1}</h1><p>${body}</p></body></html>`;
    expect(judgePage(page('Senior Frontend Developer', 'London office, full-time'), lists)).toEqual({ keep: true, title: 'Senior Frontend Developer' });
    expect(judgePage(page('Junior Frontend Developer', 'London, full-time'), lists).keep).toBe(false);
    expect(judgePage(page('Senior Frontend Developer', 'Paris, full-time'), lists).keep).toBe(false);
    expect(judgePage(page('Senior Frontend Developer', 'London, part-time only'), lists).keep).toBe(false);
  });

  it('job title suggestions skip given titles', () => {
    expect(parseTitles('{"titles":["React Developer","frontend developer","UI Engineer"]}', ['Frontend Developer'])).toEqual(['React Developer', 'UI Engineer']);
  });
});
