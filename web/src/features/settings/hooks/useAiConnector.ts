// AI connector state (model list for the per-step model choosers, status for the AI connectors screen).
import { useEffect, useState } from 'react';
import type { AiConnectorInfo } from '@gatecrasher/scripts/contracts';
import { api } from '../../../lib/api';

export function useAiConnector(): [AiConnectorInfo | null, (i: AiConnectorInfo) => void] {
  const [info, setInfo] = useState<AiConnectorInfo | null>(null);
  useEffect(() => {
    api.settings.ai().then(setInfo, () => undefined);
  }, []);
  return [info, setInfo];
}
