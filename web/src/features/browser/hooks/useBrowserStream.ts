// Live view of the user's server browser: reads /api/browser/stream (Server-Sent Events over fetch, so the auth
// header can be sent) and keeps the latest page state and JPEG frame. Reconnects after drops.
import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase';
import type { BrowserState } from '../../../lib/api';

const RETRY_MS = 2_000;

export function useBrowserStream() {
  const [state, setState] = useState<BrowserState>({ url: '', loading: false, action: null });
  const [frame, setFrame] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    const onEvent = (block: string) => {
      let event = 'message';
      const data: string[] = [];
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
      }
      if (!data.length) return;
      if (event === 'frame') setFrame(`data:image/jpeg;base64,${data.join('')}`);
      else if (event === 'state') setState(JSON.parse(data.join('\n')) as BrowserState);
    };

    const connect = async () => {
      while (!abort.signal.aborted) {
        try {
          const { data } = await supabase.auth.getSession();
          const res = await fetch('/api/browser/stream', {
            headers: data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {},
            signal: abort.signal,
          });
          if (!res.ok || !res.body) throw new Error(res.statusText);
          setConnected(true);
          const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
          let buf = '';
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += value;
            let i;
            while ((i = buf.indexOf('\n\n')) >= 0) {
              onEvent(buf.slice(0, i));
              buf = buf.slice(i + 2);
            }
          }
        } catch {
          // dropped: retry below
        }
        setConnected(false);
        if (!abort.signal.aborted) await new Promise((r) => setTimeout(r, RETRY_MS));
      }
    };
    void connect();
    return () => abort.abort();
  }, []);

  return { state, frame, connected };
}
