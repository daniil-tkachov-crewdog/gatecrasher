// Full workflow report: header, stats, job table, errors. Used on the Dashboard (last run) and in Account → Storage → Reports.
// Ported from Job Spammer ui/features/dashboard/WorkflowReport.tsx (ReportView + OutcomeBadge).
import { Stat } from '@gatecrasher/design';
import { searchProcessLabel, type ReportJobStatus, type ReportOutcome, type WorkflowReport } from '@gatecrasher/scripts/contracts';

type Tone = 'success' | 'warning' | 'danger' | 'muted';

const OUTCOME: Record<ReportOutcome, { label: string; tone: Tone }> = {
  completed: { label: 'Completed', tone: 'success' },
  stopped: { label: 'Stopped', tone: 'warning' },
  failed: { label: 'Failed', tone: 'danger' },
};

const STATUS: Record<ReportJobStatus, { label: string; tone: Tone; reasonTone: Tone }> = {
  submitted: { label: 'Successful', tone: 'success', reasonTone: 'muted' },
  unsuccessful: { label: 'Unsuccessful', tone: 'danger', reasonTone: 'danger' },
  'action-required': { label: 'Action required', tone: 'warning', reasonTone: 'warning' },
  'not-processed': { label: 'Not processed', tone: 'muted', reasonTone: 'muted' },
  'no-jobs': { label: 'No job adverts', tone: 'muted', reasonTone: 'muted' },
  'scan-failed': { label: 'Error', tone: 'danger', reasonTone: 'danger' },
};

const time = (ts: number) => new Date(ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function duration(ms: number): string {
  const m = Math.round(ms / 60000);
  if (m < 1) return `${Math.max(1, Math.round(ms / 1000))} s`;
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, '') + u.search || url;
  } catch {
    return url;
  }
}

export function ExternalLink({ url, children }: { url: string; children?: React.ReactNode }) {
  if (!url) return <span className="gc-muted">—</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" title={url} className="gc-link">
      {children ?? shortUrl(url)}
    </a>
  );
}

export function Badge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`gc-badge gc-badge-fill--${tone}`}>{children}</span>;
}

export function OutcomeBadge({ outcome }: { outcome: ReportOutcome }) {
  const o = OUTCOME[outcome];
  return <Badge tone={o.tone}>{o.label}</Badge>;
}

export function ReportView({ report, title }: { report: WorkflowReport; title?: string }) {
  const { stats, criteria } = report;
  const tone = (n: number, t: string) => (n ? `gc-text--${t}` : '');
  return (
    <div className="gc-stack">
      <div className="gc-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          {title && <h2 className="gc-card__title">{title}</h2>}
          <p className="gc-muted" style={{ margin: '4px 0 0' }}>
            {criteria.jobTitle} · {criteria.location} · {searchProcessLabel(criteria.searchProcess)}
            {criteria.companies.length > 0 && ` · Companies: ${criteria.companies.join(', ')}`}
          </p>
          <p className="gc-muted" style={{ margin: '4px 0 0' }}>
            {time(report.startedAt)} → {time(report.finishedAt)} ({duration(report.finishedAt - report.startedAt)})
          </p>
        </div>
        <OutcomeBadge outcome={report.outcome} />
      </div>


      <div className="gc-grid-4">
        <Stat label="Companies with jobs" value={`${stats.companiesWithJobs}/${stats.companies}`} />
        <Stat label="Job adverts" value={stats.jobAdverts} />
        <Stat label="Successful" value={<span className="gc-text--success">{stats.submitted}</span>} />
        <Stat label="Unsuccessful" value={<span className={tone(stats.unsuccessful, 'danger')}>{stats.unsuccessful}</span>} />
        <Stat label="Action required" value={<span className={tone(stats.actionRequired, 'warning')}>{stats.actionRequired}</span>} />
        <Stat label="Not processed" value={stats.notProcessed} />
        <Stat label="Errors" value={<span className={tone(stats.errors, 'danger')}>{stats.errors}</span>} />
        <Stat label="Duration" value={duration(report.finishedAt - report.startedAt)} />
      </div>

      {report.jobs.length > 0 ? (
        <div className="gc-table-wrap gc-table-scroll">
          <table className="gc-table" style={{ tableLayout: 'fixed', minWidth: 560 }}>
            <thead>
              <tr><th style={{ width: '20%' }}>Company</th><th style={{ width: '25%' }}>Home page</th><th>Job advert</th></tr>
            </thead>
            <tbody>
              {report.jobs.map((j, i) => {
                const s = STATUS[j.status];
                return (
                  <tr key={`${j.url || j.company}-${i}`} style={{ verticalAlign: 'top' }}>
                    <td style={{ overflowWrap: 'anywhere' }}>{j.company}</td>
                    <td style={{ overflowWrap: 'anywhere' }}><ExternalLink url={j.homePage} /></td>
                    <td>
                      <div className="gc-stack" style={{ gap: 4 }}>
                        <span><Badge tone={s.tone}>{s.label}</Badge></span>
                        {j.url && <span style={{ overflowWrap: 'anywhere' }}><ExternalLink url={j.url} /></span>}
                        {j.title && <span className="gc-hint">{j.title}</span>}
                        {j.reason && <span className={`gc-hint gc-text--${s.reasonTone}`}>{j.reason}</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="gc-muted" style={{ margin: 0 }}>No companies or job adverts in this run.</p>
      )}

      {report.issues.length > 0 && (
        <details className="gc-substep">
          <summary style={{ cursor: 'pointer', fontWeight: 500 }}>Errors and action required ({report.issues.length})</summary>
          <ul className="gc-issue-list">
            {report.issues.map((it, i) => (
              <li key={i}>
                <span className="gc-mono gc-muted">{new Date(it.time).toLocaleTimeString()}</span>{' '}
                <span className={it.type === 'error' ? 'gc-text--danger' : 'gc-text--warning'}>{it.type === 'error' ? 'Error' : 'Action required'}:</span> {it.message}
                {it.details && <div className="gc-hint gc-clamp-2">{it.details}</div>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
