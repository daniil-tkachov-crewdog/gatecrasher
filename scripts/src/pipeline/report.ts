// Collects what happens during one workflow run and turns it into a WorkflowReport when the run ends.
// The runner calls it at a few points; errors and "action required" log lines are added by the server's log wrapper.
// Ported from Job Spammer core/reports/reportBuilder.ts (saving is done by the server).
import type { ReportIssue, ReportJob, ReportJobStatus, ReportOutcome, SearchCriteria, WorkflowReport } from '../shared/contracts';
import type { JobAdvert, SourceCompany } from './types';

const MAX_ISSUES = 300;

const homePageOf = (domain: string): string => (domain ? `https://${domain}` : '');
function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

export interface ReportBuilder {
  companies(list: SourceCompany[]): void;
  jobs(list: JobAdvert[]): void;
  /** A company with no job adverts whose website scan failed: shown as an error with this reason. */
  companyError(name: string, reason: string): void;
  result(url: string, status: ReportJobStatus, reason: string): void;
  issue(type: ReportIssue['type'], message: string, details?: string): void;
  build(outcome: ReportOutcome): WorkflowReport;
}

export function createReport(criteria: SearchCriteria, startedAt = Date.now()): ReportBuilder {
  let companies: SourceCompany[] = [];
  let adverts: JobAdvert[] = [];
  const results = new Map<string, { status: ReportJobStatus; reason: string }>();
  const issues: ReportIssue[] = [];
  const companyErrors = new Map<string, string>();

  return {
    companies: (list) => void (companies = list),
    jobs: (list) => void (adverts = list),
    companyError: (name, reason) => void companyErrors.set(name, reason),
    result: (url, status, reason) => void results.set(url, { status, reason }),
    issue(type, message, details) {
      if (issues.length < MAX_ISSUES) issues.push({ time: Date.now(), type, message, ...(details ? { details } : {}) });
    },
    build(outcome) {
      const domainOf = new Map(companies.map((c) => [c.name, c.domain]));
      const notReached = outcome === 'stopped' ? 'Not reached: the workflow was stopped' : outcome === 'failed' ? 'Not reached: the workflow ended with an error' : 'Not processed';
      const jobRows: ReportJob[] = adverts.map((j) => {
        const r = results.get(j.url) ?? { status: 'not-processed' as const, reason: notReached };
        const domain = domainOf.get(j.company);
        return { company: j.company, homePage: domain ? homePageOf(domain) : originOf(j.url), url: j.url, title: [j.title, j.location].filter(Boolean).join(' — '), ...r };
      });
      const withJobs = new Set(adverts.map((j) => j.company));
      const noJobRows: ReportJob[] = companies
        .filter((c) => !withJobs.has(c.name))
        .map((c): ReportJob => {
          const error = companyErrors.get(c.name);
          return {
            company: c.name,
            homePage: homePageOf(c.domain),
            url: '',
            title: '',
            status: error ? 'scan-failed' : 'no-jobs',
            reason: error ?? (adverts.length || outcome === 'completed' ? 'No matching job adverts found on the company website' : notReached),
          };
        });
      const count = (s: ReportJobStatus): number => jobRows.filter((r) => r.status === s).length;
      return {
        id: `r${startedAt}`,
        startedAt,
        finishedAt: Date.now(),
        outcome,
        criteria: { jobTitle: criteria.jobTitle, location: criteria.location, companies: criteria.companies, searchProcess: criteria.searchProcess },
        stats: {
          companies: companies.length,
          companiesWithJobs: withJobs.size,
          jobAdverts: adverts.length,
          submitted: count('submitted'),
          unsuccessful: count('unsuccessful'),
          actionRequired: count('action-required'),
          notProcessed: count('not-processed'),
          errors: issues.filter((i) => i.type === 'error').length,
        },
        jobs: [...jobRows, ...noJobRows],
        issues,
        storagePath: '',
      };
    },
  };
}
