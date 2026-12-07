// Logs tab: live-updating list of everything the app does, newest first, with a type filter.
// Jumps to the newest entry (top) when a log arrives, unless the user has scrolled down to read older ones.
// A "back to top" button appears once the user has scrolled down. Ported from Job Spammer ui/features/logs/LogsScreen.tsx.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, ChoiceChips, Icon, PageHeader } from '@gatecrasher/design';
import { LOG_TYPES, type LogType } from '@gatecrasher/scripts/contracts';
import { LogItem, TYPE_STYLE } from './components/LogItem';
import { useLogs } from './hooks/useLogs';

const FILTERS: { value: LogType | ''; label: string }[] = [{ value: '', label: 'All types' }, ...LOG_TYPES.map((t) => ({ value: t, label: TYPE_STYLE[t].label }))];

const TOP_THRESHOLD_PX = 40;
const SHOW_TOP_BUTTON_PX = 400;

export function LogsPage() {
  const [type, setType] = useState<LogType | ''>('');
  const { logs, hasMore, loading, loadingMore, loadMore, error } = useLogs(type || undefined);
  const newestFirst = useMemo(() => [...logs].reverse(), [logs]);
  const atTop = useRef(true);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      atTop.current = window.scrollY <= TOP_THRESHOLD_PX;
      setShowTop(window.scrollY > SHOW_TOP_BUTTON_PX);
    };
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (atTop.current) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [logs.length]);

  return (
    <>
      <PageHeader
        title="Logs"
        description="Step-by-step history of searches, matches and applications."
        actions={<span className="gc-text--muted">{logs.length} entries loaded</span>}
      />
      <div className="gc-toolbar">
        <ChoiceChips<LogType | ''> scroll options={FILTERS} value={type} onChange={setType} />
      </div>
      {error && <div className="gc-alert gc-alert--danger" style={{ marginBottom: 16 }}>{error}</div>}
      <ol className="gc-log-list">
        {newestFirst.map((l) => <LogItem key={l.id} entry={l} />)}
      </ol>
      {!loading && !logs.length && !error && <p className="gc-empty">No logs yet.</p>}
      {hasMore && (
        <div className="gc-load-more">
          <Button disabled={loadingMore} onClick={() => void loadMore()}>{loadingMore ? 'Loading…' : 'Load older logs'}</Button>
        </div>
      )}
      {showTop && (
        <button type="button" className="gc-back-top" title="Back to top" aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><Icon name="up" /></button>
      )}
    </>
  );
}
