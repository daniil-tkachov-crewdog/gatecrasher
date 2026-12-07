import { Button, Card, Chip, PageHeader } from '@gatecrasher/design';

export function BrowserPage() {
  return (
    <>
      <PageHeader title="Browser" description="Watch the workflow browse company websites and take over when needed." />
      <div className="gc-stack">
        <Card>
          <div className="gc-row" style={{ justifyContent: 'space-between' }}>
            <div className="gc-row">
              <Chip tone="warning">Action required</Chip>
              <span style={{ color: 'var(--muted)' }}>The workflow is waiting for you to finish this step.</span>
            </div>
            <Button variant="primary">Done, continue</Button>
          </div>
        </Card>
        <Card>
          <div className="gc-row" style={{ flexWrap: 'nowrap', marginBottom: 12 }}>
            <Button variant="ghost" aria-label="Back">←</Button>
            <Button variant="ghost" aria-label="Forward">→</Button>
            <Button variant="ghost" aria-label="Reload">⟳</Button>
            <Button variant="ghost" aria-label="Home">⌂</Button>
            <input className="gc-input" placeholder="Enter address" style={{ flex: 1 }} />
            <Button>Go</Button>
          </div>
          <div style={{ height: 520, background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 'var(--r-sm)', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>
            Live browser view
          </div>
        </Card>
      </div>
    </>
  );
}
