// Account → Storage: two folders — Reports (opens the full report), Accounts (website accounts made by the
// "Create an account" step). Ported from Job Spammer StorageScreen.tsx. Saved CVs live in the CV tab.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, Icon, Modal, PageHeader } from '@gatecrasher/design';
import type { SiteAccount, SiteAccountStatus } from '@gatecrasher/scripts/contracts';
import { api, type StoredReport } from '../../../lib/api';
import { ExternalLink, OutcomeBadge, ReportView } from '../../dashboard/components/ReportView';
import { fill, useLabels } from '../../../lib/ui';

const ACCOUNT_STATUS: Record<SiteAccountStatus, 'statusCreated' | 'statusReset' | 'statusLoggedIn'> = { created: 'statusCreated', password_reset: 'statusReset', logged_in: 'statusLoggedIn' };
const when = (ms: number) => new Date(ms).toLocaleString();

/** Saved password of a website account: hidden until "Show" is clicked. */
function AccountPassword({ account }: { account: SiteAccount }) {
  const [password, setPassword] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const L = useLabels('storage');
  if (!account.hasPassword) return <span className="gc-muted">—</span>;
  if (password !== null)
    return (
      <span className="gc-row" style={{ gap: 6, flexWrap: 'nowrap' }}>
        <code>{password}</code>
        <button type="button" className="gc-link" onClick={() => void navigator.clipboard?.writeText(password)}>{L.copy}</button>
        <button type="button" className="gc-link" onClick={() => setPassword(null)}>{L.hide}</button>
      </span>
    );
  return (
    <span>
      <button type="button" className="gc-link" onClick={() => api.account.accountPassword(account.domain, account.email).then((r) => setPassword(r.password), (e: Error) => setError(e.message))}>
        {L.show}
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
  const L = useLabels('storage');

  const load = () => {
    setError(null);
    const fail = (e: Error) => setError(e.message);
    api.account.reports().then(setReports, fail);
    api.account.accounts().then(setAccounts, fail);
  };
  useEffect(load, []);

  const folders = [
    { id: 'reports', label: L.reports, count: reports?.length },
    { id: 'accounts', label: L.accounts, count: accounts?.length },
  ] as const;

  const list = folder === 'reports' ? reports : accounts;

  return (
    <>
      <PageHeader
        title={L.title}
        description={L.description}
        actions={<><Button onClick={load}>{L.refresh}</Button><Link to=".." relative="path" className="gc-btn"><Icon name="back" />{L.back}</Link></>}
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
        <EmptyState>{L.loading}</EmptyState>
      ) : list.length === 0 ? (
        <div className="gc-card gc-muted">
          {folder === 'reports'
            ? L.noReports
            : L.noAccounts}
        </div>
      ) : (
        <div className="gc-table-wrap gc-table-scroll">
          <table className="gc-table" style={{ minWidth: 560 }}>
            {folder === 'reports' && (
              <>
                <thead><tr><th>{L.colReport}</th><th>{L.colSummary}</th><th>{L.colFinished}</th></tr></thead>
                <tbody>
                  {reports!.map((r) => (
                    <tr key={r.id}>
                      <td><button type="button" className="gc-link gc-truncate" onClick={() => setOpenReport(r)}>{r.title}</button></td>
                      <td>
                        <div className="gc-row" style={{ flexWrap: 'nowrap', gap: 8 }}>
                          <OutcomeBadge outcome={r.outcome} />
                          <span className="gc-muted gc-truncate">
                            {fill(L.summary, { title: r.criteria.jobTitle, ok: r.stats.submitted, bad: r.stats.unsuccessful, action: r.stats.actionRequired })}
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
                <thead><tr><th>{L.colWebsite}</th><th>{L.colEmail}</th><th>{L.colPassword}</th><th>{L.colLastStep}</th><th>{L.colLastUsed}</th></tr></thead>
                <tbody>
                  {accounts!.map((a) => (
                    <tr key={`${a.domain}|${a.email}`}>
                      <td><ExternalLink url={a.url}>{a.domain}</ExternalLink></td>
                      <td className="gc-muted">{a.email}</td>
                      <td className="gc-nowrap"><AccountPassword account={a} /></td>
                      <td className="gc-muted gc-nowrap" title={fill(L.firstCreated, { date: when(a.createdAt) })}>{L[ACCOUNT_STATUS[a.status]]}</td>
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
