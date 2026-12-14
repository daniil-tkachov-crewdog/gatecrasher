// "Let me choose": the jobs the workflow found, with a tick box each. The run waits until the user confirms,
// then applies only to the ticked jobs.
import { useState } from 'react';
import { Button } from '@gatecrasher/design';
import type { FoundJob } from '../../../lib/api';
import { fill, useLabels } from '../../../lib/ui';

export function JobPicker({ jobs, onSubmit }: { jobs: FoundJob[]; onSubmit: (urls: string[]) => void }) {
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(jobs.map((j) => j.url)));
  const [sent, setSent] = useState(false);
  const L = useLabels('dashboard');
  const toggle = (url: string) =>
    setTicked((t) => {
      const n = new Set(t);
      if (n.has(url)) n.delete(url);
      else n.add(url);
      return n;
    });
  const all = ticked.size === jobs.length;

  return (
    <div className="gc-stack" style={{ gap: 8 }}>
      <div className="gc-row" style={{ alignItems: 'center' }}>
        <strong>{fill(L.pickTitle, { n: ticked.size, total: jobs.length })}</strong>
        <span style={{ flex: 1 }} />
        <Button onClick={() => setTicked(all ? new Set() : new Set(jobs.map((j) => j.url)))}>{all ? L.untickAll : L.tickAll}</Button>
      </div>
      <div className="gc-stack" style={{ gap: 4, maxHeight: 360, overflowY: 'auto' }}>
        {jobs.map((j) => (
          <label key={j.url} className="gc-check" style={{ alignItems: 'flex-start' }}>
            <input type="checkbox" checked={ticked.has(j.url)} onChange={() => toggle(j.url)} />
            <span>
              {j.company}
              {j.title && ` — ${j.title}`}
              {j.location && <span className="gc-text--muted"> · {j.location}</span>}
              <br />
              <a href={j.url} target="_blank" rel="noreferrer" className="gc-text--muted" style={{ fontSize: 12, wordBreak: 'break-all' }}>{j.url}</a>
            </span>
          </label>
        ))}
      </div>
      <div className="gc-row">
        <Button variant="primary" disabled={sent} onClick={() => { setSent(true); onSubmit([...ticked]); }}>
          {fill(ticked.size === 1 ? L.applyOne : L.applyMany, { n: ticked.size })}
        </Button>
      </div>
    </div>
  );
}
