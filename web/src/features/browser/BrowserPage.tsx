// Browser tab: live view of the user's server browser, where the workflow works and the user takes over when needed
// (captcha, login). Ported from Job Spammer ui/features/browser/BrowserScreen.tsx + ActionRequiredBanner.tsx.
import { Button, PageHeader } from '@gatecrasher/design';
import { api } from '../../lib/api';
import { AddressBar } from './components/AddressBar';
import { LiveView } from './components/LiveView';
import { useBrowserStream } from './hooks/useBrowserStream';

export function BrowserPage() {
  const { state, frame, connected } = useBrowserStream();

  return (
    <>
      <PageHeader title="Browser" description="Watch the workflow browse company websites and take over when needed." />
      <div className="gc-stack">
        {state.action && (
          <div className="gc-controls">
            <span style={{ display: 'flex', flexDirection: 'column' }}>
              <span className="gc-badge gc-badge-fill--warning">Action required</span>
              <span style={{ fontSize: 14, marginTop: 2 }}>{state.action}</span>
              <span className="gc-muted" style={{ fontSize: 13, marginTop: 2 }}>
                {state.skippable ? 'Fix it below and the workflow carries on, or skip this application.' : 'The workflow waits until you finish this step.'}
              </span>
            </span>
            <span className="gc-row" style={{ gap: 8 }}>
              {state.skippable && <Button onClick={() => void api.browser.skip()}>Skip this application</Button>}
              <Button variant="primary" onClick={() => void api.browser.done()}>Done, continue</Button>
            </span>
          </div>
        )}
        <div className="gc-card" style={{ padding: 12 }}>
          <AddressBar url={state.url} loading={state.loading} />
          <LiveView frame={frame} connected={connected} />
        </div>
      </div>
    </>
  );
}
