// Workflow status for the Dashboard: loaded on open and polled while a run is active (the run lives on the server).
import { useCallback, useEffect, useState } from 'react';
import { api, type WorkflowState } from '../../../lib/api';

const POLL_MS = 2000;
const IDLE: WorkflowState = { status: 'idle', current: '', queue: [], pendingJobs: [] };

export function useWorkflow() {
  const [state, setState] = useState<WorkflowState>(IDLE);
  const [error, setError] = useState('');

  const apply = useCallback(async (p: Promise<WorkflowState>) => {
    try {
      setState(await p);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => { void apply(api.workflow.status()); }, [apply]);

  const active = state.status !== 'idle';
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => void apply(api.workflow.status()), POLL_MS);
    return () => clearInterval(t);
  }, [active, apply]);

  return { state, error, apply };
}
