// Log lines for the Logs tab: the latest page from the server, older pages on request, and new / updated lines live
// through Supabase Realtime (own rows only, by RLS). Replaces Job Spammer's useLogs (IPC onNew / onUpdate).
import { useCallback, useEffect, useRef, useState } from 'react';
import { logRowToEntry, type LogEntry, type LogRow, type LogType } from '@gatecrasher/scripts/contracts';
import { api } from '../../../lib/api';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../auth/AuthProvider';

const matches = (e: LogEntry, type: LogType | undefined) => !type || e.type === type;

export function useLogs(type: LogType | undefined) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const typeRef = useRef(type);
  typeRef.current = type;

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const page = await api.logs.list(undefined, type);
      setLogs(page.entries);
      setHasMore(page.hasMore);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [type]);

  useEffect(() => { void reload(); }, [reload]);

  useEffect(() => {
    if (!userId) return;
    const upsert = (row: LogRow) => {
      const e = logRowToEntry(row);
      if (!matches(e, typeRef.current)) return;
      setLogs((list) => {
        const i = list.findIndex((x) => x.id === e.id);
        if (i < 0) return [...list, e];
        const next = [...list];
        next[i] = e;
        return next;
      });
    };
    const channel = supabase
      .channel(`logs:${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'logs', filter: `user_id=eq.${userId}` }, (p) => upsert(p.new as LogRow))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'logs', filter: `user_id=eq.${userId}` }, (p) => upsert(p.new as LogRow))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'logs', filter: `user_id=eq.${userId}` }, (p) => {
        const id = String((p.old as { id?: number }).id ?? '');
        setLogs((list) => list.filter((x) => x.id !== id));
      })
      .subscribe();
    return () => void supabase.removeChannel(channel);
  }, [userId]);

  const loadMore = useCallback(async () => {
    const oldest = logs[0];
    if (!oldest || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await api.logs.list(oldest.id, type);
      setLogs((list) => [...page.entries.filter((e) => !list.some((x) => x.id === e.id)), ...list]);
      setHasMore(page.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingMore(false);
    }
  }, [logs, loadingMore, type]);

  return { logs, hasMore, loading, loadingMore, loadMore, error };
}
