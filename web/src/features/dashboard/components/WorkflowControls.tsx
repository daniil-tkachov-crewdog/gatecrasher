// Start / Pause / Resume / Stop buttons + status. Pause and Stop only appear while the workflow runs.
// Ported from Job Spammer ui/features/dashboard/WorkflowControls.tsx.
import { Button, Icon } from '@gatecrasher/design';
import type { WorkflowStatus } from '@gatecrasher/scripts/contracts';
import type { WorkflowState } from '../../../lib/api';

const STATUS: Record<WorkflowStatus, { label: string; dot: string }> = {
  idle: { label: 'Idle', dot: 'gc-status__dot--idle' },
  running: { label: 'Running', dot: 'gc-status__dot--success gc-pulse' },
  paused: { label: 'Paused', dot: 'gc-status__dot--warning' },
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
  return (
    <div className="gc-controls">
      <span className="gc-status" style={{ minWidth: 0 }}>
        <span className={`gc-status__dot ${s.dot}`} />
        {s.label}
        {state.current && <span className="gc-text--muted"> · “{state.current}”{state.queue.length ? ` · next: ${state.queue.join(', ')}` : ''}</span>}
      </span>
      <span className="gc-row" style={{ gap: 8 }}>
        {state.status === 'idle' && <Button variant="primary" style={{ minWidth: 140 }} disabled={!canStart} onClick={onStart}><Icon name="play" size={16} />Start</Button>}
        {state.status === 'running' && <Button onClick={onPause}><Icon name="pause" size={16} />Pause</Button>}
        {state.status === 'paused' && <Button variant="primary" onClick={onResume}><Icon name="play" size={16} />Resume</Button>}
        {state.status !== 'idle' && <Button variant="danger" onClick={onStop}><Icon name="stop" size={16} />Stop</Button>}
      </span>
    </div>
  );
}
