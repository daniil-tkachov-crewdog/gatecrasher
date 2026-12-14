// Browser tab: live view of the user's server browser, where the workflow works and the user takes over when needed
// (captcha, login). Ported from Job Spammer ui/features/browser/BrowserScreen.tsx + ActionRequiredBanner.tsx.
import { Button, PageHeader } from '@gatecrasher/design';
import { api } from '../../lib/api';
import { AddressBar } from './components/AddressBar';
import { LiveView } from './components/LiveView';
import { useBrowserStream } from './hooks/useBrowserStream';
import { useLabels } from '../../lib/ui';

export function BrowserPage() {
  const { state, frame, connected } = useBrowserStream();
  const L = useLabels('browser');

  return (
    <>
      <PageHeader title={L.title} description={L.description} />
      <div className="gc-stack">
        {state.action && (
          <div className="gc-controls">
            <span style={{ display: 'flex', flexDirection: 'column' }}>
              <span className="gc-badge gc-badge-fill--warning">{L.actionRequired}</span>
              <span style={{ fontSize: 14, marginTop: 2 }}>{state.action}</span>
              <span className="gc-muted" style={{ fontSize: 13, marginTop: 2 }}>
                {state.skippable ? L.skippableHint : L.waitHint}
              </span>
            </span>
            <span className="gc-row" style={{ gap: 8 }}>
              {state.skippable && <Button onClick={() => void api.browser.skip()}>{L.skip}</Button>}
              <Button variant="primary" onClick={() => void api.browser.done()}>{L.done}</Button>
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
