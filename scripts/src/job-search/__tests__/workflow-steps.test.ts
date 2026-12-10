import { describe, expect, it } from 'vitest';
import { boardSearchUrl, dropBanned, getEntryData, judgePage, parseCompanies, parseTitles, pickBoardAdverts, titleMatcher, titleMatchesRole } from '../index';
import { ADMIN_DEFAULTS } from '../../settings/defaults';
import type { SearchCriteria } from '../../shared/contracts';

const criteria: SearchCriteria = {
  jobTitle: 'Frontend Developer', jobTitles: ['Frontend Developer'], location: 'London, UK', companies: [], jobTypes: ['full-time'],
  seniority: ['senior'], sector: '', companyCount: 10, searchProcess: 'ai',
};

describe('workflow steps', () => {
  it('entry data: unused / empty fields become "any" and drop out of lists', () => {
    const { values, lists } = getEntryData(criteria, { ...ADMIN_DEFAULTS.entry(), seniority: false });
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

  it('keeps a careers site on another domain, never a job board', () => {
    const out = JSON.stringify({ companies: [
      { name: 'Barclays', domain: 'barclays.com', careersUrl: 'https://search.jobs.barclays/' },
      { name: 'Amazon', domain: 'amazon.co.uk', careersUrl: 'https://www.amazon.jobs/en/' },
      { name: 'Lloyds', domain: 'lloydsbankinggroup.com', careersUrl: 'https://lbg.wd3.myworkdayjobs.com/lbg_Careers' },
      { name: 'Y', domain: 'y.com', careersUrl: 'https://uk.indeed.com/cmp/y/jobs' },
    ] });
    expect(parseCompanies(out).map((c) => c.careersUrl)).toEqual([
      'https://search.jobs.barclays/',
      'https://www.amazon.jobs/en/',
      'https://lbg.wd3.myworkdayjobs.com/lbg_Careers',
      '',
    ]);
  });

  it('keeps only adverts for the role searched', () => {
    const ok = (t: string) => titleMatchesRole(['Web designer'], t);
    expect(ok('Digital Designer (3 days/week)')).toBe(true);
    expect(ok('Director of Product Design')).toBe(true);
    expect(ok('Web Designer')).toBe(true);
    expect(ok('Senior Full Stack Software Engineer')).toBe(false);
    expect(ok('Product Manager')).toBe(false);
    expect(ok('Privacy Notice')).toBe(false);
    expect(titleMatchesRole(['Frontend developer'], 'Senior Front-end Developer')).toBe(true);
  });

  it('title matcher needs every meaningful word', () => {
    expect(titleMatcher('Frontend Developer')('Senior Frontend Developer (React)')).toBe(7);
    expect(titleMatcher('Frontend Developer')('Backend Developer')).toBe(-1);
  });

  it('judges database pages by title, location, seniority and job type', () => {
    const lists = getEntryData(criteria, ADMIN_DEFAULTS.entry()).lists;
    const page = (h1: string, body: string) => `<html><head><title>${h1}</title></head><body><h1>${h1}</h1><p>${body}</p></body></html>`;
    expect(judgePage(page('Senior Frontend Developer', 'London office, full-time'), lists)).toEqual({ keep: true, title: 'Senior Frontend Developer' });
    expect(judgePage(page('Junior Frontend Developer', 'London, full-time'), lists).keep).toBe(false);
    expect(judgePage(page('Senior Frontend Developer', 'Paris, full-time'), lists).keep).toBe(false);
    expect(judgePage(page('Senior Frontend Developer', 'London, part-time only'), lists).keep).toBe(false);
  });

  it('database filter uses only the criteria the admin ticked and the admin word lists', () => {
    const lists = getEntryData({ ...criteria, sector: 'Fintech' }, ADMIN_DEFAULTS.entry()).lists;
    const page = (h1: string, body: string) => `<html><head><title>${h1}</title></head><body><h1>${h1}</h1><p>${body}</p></body></html>`;
    const f = ADMIN_DEFAULTS.dbFilter();
    // Seniority off: a junior page is kept.
    expect(judgePage(page('Junior Frontend Developer', 'London, full-time'), lists, { ...f, match: { ...f.match, seniority: false } }).keep).toBe(true);
    // Admin word list: "Staff" now names Senior, "Senior" no longer does.
    const words = { ...f, seniorityWords: { ...f.seniorityWords, senior: ['staff'] } };
    expect(judgePage(page('Staff Frontend Developer', 'London, full-time'), lists, words).keep).toBe(true);
    // Sector on: the page must name it.
    const sector = { ...f, match: { ...f.match, sector: true } };
    expect(judgePage(page('Senior Frontend Developer', 'London, full-time'), lists, sector).keep).toBe(false);
    expect(judgePage(page('Senior Frontend Developer', 'London, full-time, fintech'), lists, sector).keep).toBe(true);
    // "Full time" written with a space still counts as Full-time.
    expect(judgePage(page('Senior Frontend Developer', 'London, full time'), lists).keep).toBe(true);
  });

  it('job board search URL: entry data URL-encoded, unused fields empty', () => {
    const { values } = getEntryData({ ...criteria, location: 'London, UK' }, { ...ADMIN_DEFAULTS.entry(), seniority: false });
    expect(boardSearchUrl('https://b.com/jobs?q={JOB_TITLE}&l={LOCATION}&lvl={SENIORITY}', values)).toBe('https://b.com/jobs?q=Frontend%20Developer&l=London%2C%20UK&lvl=');
  });

  it('job board results: keeps advert links on the board with the job title', () => {
    const lists = getEntryData(criteria, ADMIN_DEFAULTS.entry()).lists;
    const search = 'https://www.reed.co.uk/jobs?keywords=Frontend%20Developer';
    const picked = pickBoardAdverts(
      [
        { url: 'https://www.reed.co.uk/jobs/senior-frontend-developer/55512345', text: 'Senior Frontend Developer' },
        { url: 'https://www.reed.co.uk/jobs/backend-developer/55512346', text: 'Backend Developer' },
        { url: 'https://www.reed.co.uk/jobs', text: 'Frontend Developer jobs' },
        { url: 'https://www.reed.co.uk/account/login', text: 'Frontend Developer log in' },
        { url: 'https://other.com/jobs/frontend-developer-1234567', text: 'Frontend Developer' },
        { url: 'https://www.reed.co.uk/jobs/senior-frontend-developer/55512345', text: 'Frontend Developer' },
      ],
      search,
      lists,
    );
    expect(picked.map((l) => l.url)).toEqual(['https://www.reed.co.uk/jobs/senior-frontend-developer/55512345']);
    // Country subdomains of the board count as the board.
    expect(pickBoardAdverts([{ url: 'https://uk.indeed.com/viewjob?jk=abc123', text: 'Frontend Developer' }], 'https://www.indeed.com/jobs?q=x', lists)).toHaveLength(1);
  });

  it('job title suggestions skip given titles', () => {
    expect(parseTitles('{"titles":["React Developer","frontend developer","UI Engineer"]}', ['Frontend Developer'])).toEqual(['React Developer', 'UI Engineer']);
  });
});
