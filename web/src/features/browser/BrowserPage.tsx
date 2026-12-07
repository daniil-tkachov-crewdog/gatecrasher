import { Button, Icon, PageHeader } from '@gatecrasher/design';

export function BrowserPage() {
  return (
    <>
      <PageHeader title="Browser" description="Watch the workflow browse company websites and take over when needed." />
      <div className="gc-stack">
        <div className="gc-controls">
          <span style={{ display: 'flex', flexDirection: 'column' }}>
            <span className="gc-badge gc-badge-fill--warning">Action required</span>
            <span className="gc-muted" style={{ fontSize: 14, marginTop: 2 }}>The workflow is waiting for you to finish this step.</span>
          </span>
          <Button variant="primary">Done, continue</Button>
        </div>
        <div className="gc-card" style={{ padding: 12 }}>
          <div className="gc-row" style={{ gap: 8, marginBottom: 12 }}>
            <span className="gc-row" style={{ gap: 0 }}>
              <Button variant="ghost" aria-label="Back" style={{ padding: '0 12px' }}><Icon name="back" /></Button>
              <Button variant="ghost" aria-label="Forward" style={{ padding: '0 12px' }}><Icon name="forward" /></Button>
              <Button variant="ghost" aria-label="Reload" style={{ padding: '0 12px' }}><Icon name="reload" /></Button>
              <Button variant="ghost" aria-label="Home" style={{ padding: '0 12px' }}><Icon name="home" /></Button>
            </span>
            <input className="gc-input" placeholder="Enter address" style={{ flex: '1 1 200px', width: 'auto' }} />
            <Button>Go</Button>
          </div>
          <div className="gc-muted" style={{ height: 480, borderRadius: 'var(--r-md)', background: 'var(--surface-2)', display: 'grid', placeItems: 'center' }}>
            Live browser view
          </div>
        </div>
      </div>
    </>
  );
}
