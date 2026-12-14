// Start / Pause / Resume / Stop buttons + status. Pause and Stop only appear while the workflow runs.
// Ported from Job Spammer ui/features/dashboard/WorkflowControls.tsx.
import { Button, Icon } from '@gatecrasher/design';
import type { WorkflowStatus } from '@gatecrasher/scripts/contracts';
import type { WorkflowState } from '../../../lib/api';
import { fill, useLabels } from '../../../lib/ui';

const STATUS: Record<WorkflowStatus, { label: 'statusIdle' | 'statusRunning' | 'statusPaused'; dot: string }> = {
  idle: { label: 'statusIdle', dot: 'gc-status__dot--idle' },
  running: { label: 'statusRunning', dot: 'gc-status__dot--success gc-pulse' },
  paused: { label: 'statusPaused', dot: 'gc-status__dot--warning' },
};

interface Props {
  state: WorkflowState;
  canStart: boolean;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
}

export function WorkflowControls({ state, canStart, onStart, onPause, onResume, onStop }: Props) {
  const s = STATUS[state.status];
  const L = useLabels('dashboard');
  return (
    <div className="gc-controls">
      <span className="gc-status" style={{ minWidth: 0 }}>
        <span className={`gc-status__dot ${s.dot}`} />
        {L[s.label]}
        {state.current && <span className="gc-text--muted"> · “{state.current}”{state.queue.length ? ` · ${fill(L.next, { list: state.queue.join(', ') })}` : ''}</span>}
      </span>
      <span className="gc-row" style={{ gap: 8 }}>
        {state.status === 'idle' && <Button variant="primary" style={{ minWidth: 140 }} disabled={!canStart} onClick={onStart}><Icon name="play" size={16} />{L.start}</Button>}
        {state.status === 'running' && <Button onClick={onPause}><Icon name="pause" size={16} />{L.pause}</Button>}
        {state.status === 'paused' && <Button variant="primary" onClick={onResume}><Icon name="play" size={16} />{L.resume}</Button>}
        {state.status !== 'idle' && <Button variant="danger" onClick={onStop}><Icon name="stop" size={16} />{L.stop}</Button>}
      </span>
    </div>
  );
}
