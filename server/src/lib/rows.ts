// Database rows → shared contracts sent to the browser.
import type { CvFile, DbEntry, SiteAccount, SiteAccountStatus, WorkflowReport } from '@gatecrasher/scripts/contracts';

const ms = (ts: string | null | undefined): number => (ts ? new Date(ts).getTime() : 0);
const fileName = (path: string | null | undefined): string => (path ?? '').split('/').pop() ?? '';

export interface CvRow {
  id: string;
  title: string;
  job_url: string | null;
  job_description: string | null;
  storage_path: string;
  created_at: string;
}

export const toCvFile = (r: CvRow): CvFile => ({
  id: r.id,
  fileName: fileName(r.storage_path) || r.title,
  storagePath: r.storage_path,
  jobDescription: r.job_description ?? '',
  ...(r.job_url ? { jobUrl: r.job_url } : {}),
  createdAt: ms(r.created_at),
});

export interface ReportRow {
  id: string;
  title: string;
  summary: Partial<WorkflowReport> | null;
  storage_path: string | null;
  finished_at: string | null;
  created_at: string;
}

/** The full report is kept in `summary`; id and storage path come from the row. */
export const toReport = (r: ReportRow): WorkflowReport & { title: string } => {
  const s = r.summary ?? {};
  const finishedAt = s.finishedAt ?? ms(r.finished_at ?? r.created_at);
  return {
    id: r.id,
    title: r.title,
    startedAt: s.startedAt ?? finishedAt,
    finishedAt,
    outcome: s.outcome ?? 'completed',
    criteria: s.criteria ?? { jobTitle: '', location: '', companies: [], searchProcess: 'ai' },
    stats: s.stats ?? { companies: 0, companiesWithJobs: 0, jobAdverts: 0, submitted: 0, unsuccessful: 0, actionRequired: 0, notProcessed: 0, errors: 0 },
    jobs: s.jobs ?? [],
    issues: s.issues ?? [],
    storagePath: r.storage_path ?? '',
  };
};

export interface AccountRow {
  website_domain: string;
  login_url: string | null;
  login_email: string;
  last_status: SiteAccountStatus | null;
  created_at: string;
  last_used_at: string | null;
  password_ciphertext?: string | null;
}

export const toSiteAccount = (r: AccountRow): SiteAccount => ({
  domain: r.website_domain,
  url: r.login_url ?? `https://${r.website_domain}`,
  email: r.login_email,
  status: r.last_status ?? 'created',
  createdAt: ms(r.created_at),
  lastUsedAt: ms(r.last_used_at ?? r.created_at),
  hasPassword: !!r.password_ciphertext,
});

export interface SourceRow {
  id: string;
  type: DbEntry['type'];
  name: string;
  domain: string;
  careers_url: string;
  jobs: string[] | null;
  frozen: boolean;
  last_synced_at: string | null;
  last_error: string | null;
  created_at: string;
}

export const toDbEntry = (r: SourceRow): DbEntry => ({
  id: r.id,
  type: r.type,
  name: r.name,
  domain: r.domain,
  careersUrl: r.careers_url,
  jobs: r.jobs ?? [],
  frozen: r.frozen,
  addedAt: ms(r.created_at),
  lastSyncedAt: r.last_synced_at ? ms(r.last_synced_at) : null,
  ...(r.last_error ? { lastError: r.last_error } : {}),
});
