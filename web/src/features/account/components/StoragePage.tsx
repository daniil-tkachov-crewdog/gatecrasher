// Account → Storage: three folders — CVs (opens the PDF), Reports (opens the full report), Accounts (website accounts
// made by the "Create an account" step). Ported from Job Spammer StorageScreen.tsx; PDFs open in the browser's own viewer.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, Modal, PageHeader } from '@gatecrasher/design';
import type { CvFile, SiteAccount, SiteAccountStatus } from '@gatecrasher/scripts/contracts';
import { api, type StoredReport } from '../../../lib/api';
import { ExternalLink, OutcomeBadge, ReportView } from '../../dashboard/components/ReportView';

const ACCOUNT_STATUS: Record<SiteAccountStatus, string> = { created: 'Account created', password_reset: 'Password reset', logged_in: 'Logged in' };
const when = (ms: number) => new Date(ms).toLocaleString();

type Folder = 'cvs' | 'reports' | 'accounts';

export function StoragePage() {
  const [folder, setFolder] = useState<Folder>('cvs');
  const [cvs, setCvs] = useState<CvFile[] | null>(null);
  const [reports, setReports] = useState<StoredReport[] | null>(null);
  const [accounts, setAccounts] = useState<SiteAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openCv, setOpenCv] = useState<{ file: CvFile; url?: string; error?: string } | null>(null);
  const [openReport, setOpenReport] = useState<StoredReport | null>(null);

  const load = () => {
    setError(null);
    const fail = (e: Error) => setError(e.message);
    api.account.cvs().then(setCvs, fail);
    api.account.reports().then(setReports, fail);
    api.account.accounts().then(setAccounts, fail);
  };
  useEffect(load, []);

  const viewCv = async (file: CvFile) => {
    setOpenCv({ file });
    try {
      setOpenCv({ file, url: (await api.account.cvUrl(file.id)).url });
    } catch (e) {
      setOpenCv({ file, error: e instanceof Error ? e.message : 'Could not open the file.' });
    }
  };

  const folders = [
    { id: 'cvs', label: 'CVs', count: cvs?.length },
    { id: 'reports', label: 'Reports', count: reports?.length },
    { id: 'accounts', label: 'Accounts', count: accounts?.length },
  ] as const;

  const list = folder === 'cvs' ? cvs : folder === 'reports' ? reports : accounts;

  return (
    <>
      <PageHeader
        title="Storage"
        description="Generated CVs, workflow reports and website accounts."
        actions={<><Button onClick={load}>Refresh</Button><Link to=".."><Button>Back</Button></Link></>}
      />
      <div className="gc-row" style={{ marginBottom: 20 }}>
        {folders.map((f) => (
          <button key={f.id} type="button" className={`gc-folder ${folder === f.id ? 'gc-folder--active' : ''}`} onClick={() => setFolder(f.id)}>
            <span aria-hidden>{folder === f.id ? '📂' : '📁'}</span> {f.label}
            {f.count !== undefined && <span className="gc-muted gc-hint">({f.count})</span>}
          </button>
        ))}
      </div>

      {error && <p className="gc-error-text">{error}</p>}

      {list === null ? (
        <EmptyState>Loading…</EmptyState>
      ) : list.length === 0 ? (
        <div className="gc-card gc-muted">
          {folder === 'cvs'
            ? 'No CVs generated yet.'
            : folder === 'reports'
              ? 'No reports yet. A report is saved here each time a workflow run finishes.'
              : 'No accounts yet. Websites where the "Create an account" step creates or uses an account appear here.'}
        </div>
      ) : (
        <div className="gc-card" style={{ padding: 0 }}>
          <table className="gc-table">
            {folder === 'cvs' && (
              <>
                <thead><tr><th>CV file</th><th>Job description</th><th>Created</th></tr></thead>
                <tbody>
                  {cvs!.map((f) => (
                    <tr key={f.id}>
                      <td><button type="button" className="gc-link gc-truncate" onClick={() => void viewCv(f)}>📄 {f.fileName}</button></td>
                      <td className="gc-muted"><div className="gc-truncate" title={f.jobDescription}>{f.jobDescription || '—'}</div></td>
                      <td className="gc-muted gc-nowrap">{when(f.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </>
            )}
            {folder === 'reports' && (
              <>
                <thead><tr><th>Report file</th><th>Summary</th><th>Finished</th></tr></thead>
                <tbody>
                  {reports!.map((r) => (
                    <tr key={r.id}>
                      <td><button type="button" className="gc-link gc-truncate" onClick={() => setOpenReport(r)}>📄 {r.title}</button></td>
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
                <thead><tr><th>Website</th><th>Email</th><th>Last step</th><th>Last used</th></tr></thead>
                <tbody>
                  {accounts!.map((a) => (
                    <tr key={`${a.domain}|${a.email}`}>
                      <td><ExternalLink url={a.url}>↗ {a.domain}</ExternalLink></td>
                      <td className="gc-muted">{a.email}</td>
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

      {openCv && (
        <Modal
          title={openCv.file.fileName}
          onClose={() => setOpenCv(null)}
          wide
          footer={openCv.url && <a className="gc-btn" href={openCv.url} target="_blank" rel="noopener noreferrer">Open in new tab</a>}
        >
          {openCv.error ? (
            <p className="gc-error-text">{openCv.error}</p>
          ) : openCv.url ? (
            <iframe className="gc-pdf-frame" src={openCv.url} title={openCv.file.fileName} />
          ) : (
            <EmptyState>Loading…</EmptyState>
          )}
        </Modal>
      )}
    </>
  );
}
