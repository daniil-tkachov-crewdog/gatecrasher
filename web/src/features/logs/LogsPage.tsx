// Logs tab: live-updating list of everything the app does, newest first, with a type filter.
// Jumps to the newest entry (top) when a log arrives, unless the user has scrolled down to read older ones.
// A "back to top" button appears once the user has scrolled down. Ported from Job Spammer ui/features/logs/LogsScreen.tsx.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, ChoiceChips, Icon, PageHeader } from '@gatecrasher/design';
import { LOG_TYPES, type LogType } from '@gatecrasher/scripts/contracts';
import { LogItem, TYPE_STYLE } from './components/LogItem';
import { useLogs } from './hooks/useLogs';
import { fill, useLabels } from '../../lib/ui';


const TOP_THRESHOLD_PX = 40;
const SHOW_TOP_BUTTON_PX = 400;

export function LogsPage() {
  const L = useLabels('logs');
  const FILTERS: { value: LogType | ''; label: string }[] = [{ value: '', label: L.allTypes }, ...LOG_TYPES.map((t) => ({ value: t, label: L[TYPE_STYLE[t].label] }))];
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
        title={L.title}
        description={L.description}
        actions={<span className="gc-text--muted">{fill(L.loaded, { n: logs.length })}</span>}
      />
      <div className="gc-toolbar">
        <ChoiceChips<LogType | ''> scroll options={FILTERS} value={type} onChange={setType} />
      </div>
      {error && <div className="gc-alert gc-alert--danger" style={{ marginBottom: 16 }}>{error}</div>}
      <ol className="gc-log-list">
        {newestFirst.map((l) => <LogItem key={l.id} entry={l} />)}
      </ol>
      {!loading && !logs.length && !error && <p className="gc-empty">{L.empty}</p>}
      {hasMore && (
        <div className="gc-load-more">
          <Button disabled={loadingMore} onClick={() => void loadMore()}>{loadingMore ? L.loading : L.loadMore}</Button>
        </div>
      )}
      {showTop && (
        <button type="button" className="gc-back-top" title={L.backTop} aria-label={L.backTop} onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><Icon name="up" /></button>
      )}
    </>
  );
}
