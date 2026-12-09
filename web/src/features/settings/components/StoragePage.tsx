// Account → Storage: two folders — Reports (opens the full report), Accounts (website accounts made by the
// "Create an account" step). Ported from Job Spammer StorageScreen.tsx. Saved CVs live in the CV tab.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, Icon, Modal, PageHeader } from '@gatecrasher/design';
import type { SiteAccount, SiteAccountStatus } from '@gatecrasher/scripts/contracts';
import { api, type StoredReport } from '../../../lib/api';
import { ExternalLink, OutcomeBadge, ReportView } from '../../dashboard/components/ReportView';

const ACCOUNT_STATUS: Record<SiteAccountStatus, string> = { created: 'Account created', password_reset: 'Password reset', logged_in: 'Logged in' };
const when = (ms: number) => new Date(ms).toLocaleString();

/** Saved password of a website account: hidden until "Show" is clicked. */
function AccountPassword({ account }: { account: SiteAccount }) {
  const [password, setPassword] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!account.hasPassword) return <span className="gc-muted">—</span>;
  if (password !== null)
    return (
      <span className="gc-row" style={{ gap: 6, flexWrap: 'nowrap' }}>
        <code>{password}</code>
        <button type="button" className="gc-link" onClick={() => void navigator.clipboard?.writeText(password)}>Copy</button>
        <button type="button" className="gc-link" onClick={() => setPassword(null)}>Hide</button>
      </span>
    );
  return (
    <span>
      <button type="button" className="gc-link" onClick={() => api.account.accountPassword(account.domain, account.email).then((r) => setPassword(r.password), (e: Error) => setError(e.message))}>
        Show
      </button>
      {error && <span className="gc-error-text"> {error}</span>}
    </span>
  );
}

type Folder = 'reports' | 'accounts';

export function StoragePage() {
  const [folder, setFolder] = useState<Folder>('reports');
  const [reports, setReports] = useState<StoredReport[] | null>(null);
  const [accounts, setAccounts] = useState<SiteAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openReport, setOpenReport] = useState<StoredReport | null>(null);

  const load = () => {
    setError(null);
    const fail = (e: Error) => setError(e.message);
    api.account.reports().then(setReports, fail);
    api.account.accounts().then(setAccounts, fail);
  };
  useEffect(load, []);

  const folders = [
    { id: 'reports', label: 'Reports', count: reports?.length },
    { id: 'accounts', label: 'Accounts', count: accounts?.length },
  ] as const;

  const list = folder === 'reports' ? reports : accounts;

  return (
    <>
      <PageHeader
        title="Storage"
        description="Workflow reports and website accounts."
        actions={<><Button onClick={load}>Refresh</Button><Link to=".." relative="path" className="gc-btn"><Icon name="back" />Back</Link></>}
      />
      <div className="gc-row" style={{ gap: 8, marginBottom: 16 }}>
        {folders.map((f) => (
          <button key={f.id} type="button" className={`gc-folder ${folder === f.id ? 'gc-folder--active' : ''}`} onClick={() => setFolder(f.id)}>
            {f.label}
            {f.count !== undefined && <span className="gc-muted">· {f.count}</span>}
          </button>
        ))}
      </div>

      {error && <p className="gc-error-text">{error}</p>}

      {list === null ? (
        <EmptyState>Loading…</EmptyState>
      ) : list.length === 0 ? (
        <div className="gc-card gc-muted">
          {folder === 'reports'
            ? 'No reports yet. A report is saved here each time a workflow run finishes.'
            : 'No accounts yet. Websites where the "Create an account" step creates or uses an account appear here.'}
        </div>
      ) : (
        <div className="gc-table-wrap gc-table-scroll">
          <table className="gc-table" style={{ minWidth: 560 }}>
            {folder === 'reports' && (
              <>
                <thead><tr><th>Report file</th><th>Summary</th><th>Finished</th></tr></thead>
                <tbody>
                  {reports!.map((r) => (
                    <tr key={r.id}>
                      <td><button type="button" className="gc-link gc-truncate" onClick={() => setOpenReport(r)}>{r.title}</button></td>
                      <td>
                        <div className="gc-row" style={{ flexWrap: 'nowrap', gap: 8 }}>
                          <OutcomeBadge outcome={r.outcome} />
                          <span className="gc-muted gc-truncate">
                            {r.criteria.jobTitle} · {r.stats.submitted} successful · {r.stats.unsuccessful} unsuccessful · {r.stats.actionRequired} action required
                          </span>
                        </div>
                      </td>
                      <td className="gc-muted gc-nowrap">{when(r.finishedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </>
            )}
            {folder === 'accounts' && (
              <>
                <thead><tr><th>Website</th><th>Email</th><th>Password</th><th>Last step</th><th>Last used</th></tr></thead>
                <tbody>
                  {accounts!.map((a) => (
                    <tr key={`${a.domain}|${a.email}`}>
                      <td><ExternalLink url={a.url}>{a.domain}</ExternalLink></td>
                      <td className="gc-muted">{a.email}</td>
                      <td className="gc-nowrap"><AccountPassword account={a} /></td>
                      <td className="gc-muted gc-nowrap" title={`First created / accessed: ${when(a.createdAt)}`}>{ACCOUNT_STATUS[a.status]}</td>
                      <td className="gc-muted gc-nowrap">{when(a.lastUsedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </>
            )}
          </table>
        </div>
      )}

      {openReport && (
        <Modal title={openReport.title} onClose={() => setOpenReport(null)} wide>
          <ReportView report={openReport} />
        </Modal>
      )}

    </>
  );
}
