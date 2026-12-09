// Settings → AI connectors: OpenAI key name + API key, model, web search, status. Ported from Job Spammer AiConnectorsSettings.tsx.
// The key is stored encrypted on the server; the browser only sees a masked version.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Icon, PageHeader, Switch, TextField } from '@gatecrasher/design';
import { api } from '../../../lib/api';
import { useAiConnector } from '../hooks/useAiConnector';
import { Hint, ModelSelect, SaveBar, StatusDot } from './common';

export function AiConnectorsSettings() {
  const [info, setInfo] = useAiConnector();
  const [keyName, setKeyName] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [webSearch, setWebSearch] = useState(true);
  const [busy, setBusy] = useState<'save' | 'check' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!info) return;
    setKeyName(info.keyName);
    setModel(info.model);
    setWebSearch(info.webSearch);
  }, [info?.keyName, info?.model, info?.webSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasSavedKey = !!info?.maskedKey;
  const changed = !!info && (keyName.trim() !== info.keyName || model !== info.model || webSearch !== info.webSearch);
  const canSave = apiKey.trim() !== '' || (hasSavedKey && changed);

  const run = async (what: 'save' | 'check') => {
    setBusy(what);
    setError(null);
    try {
      setInfo(what === 'save' ? await api.settings.saveAi({ keyName, apiKey, model, webSearch }) : await api.settings.checkAi());
      if (what === 'save') setApiKey('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader title="AI connectors" description="Your OpenAI API key is used for every AI task in the app." actions={<Link to=".." relative="path" className="gc-btn"><Icon name="back" />Back</Link>} />
      <Card
        title="OpenAI"
        actions={info && <StatusDot status={busy === 'check' ? 'checking' : info.status} title={info.message} />}
      >
        <div className="gc-stack">
          <TextField label="Key name" value={keyName} onChange={(e) => setKeyName(e.target.value)} placeholder="e.g. My OpenAI key" />
          <TextField
            label="API key"
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={hasSavedKey ? `Saved: ${info?.maskedKey} — paste a new key to replace` : 'sk-...'}
          />
          {hasSavedKey && (
            <>
              <ModelSelect value={model} onChange={setModel} models={info?.models ?? []} defaultModel="" />
              {!info?.models.length && <Hint>Check the connection to load the models available for your key.</Hint>}
              <Switch label="Let the AI search the web" checked={webSearch} onChange={(e) => setWebSearch(e.target.checked)} />
            </>
          )}
          {info?.message && <Hint>{info.message}</Hint>}
          <div className="gc-row" style={{ justifyContent: 'flex-end' }}>
            {hasSavedKey && <Button onClick={() => void run('check')} disabled={!!busy}>{busy === 'check' ? 'Checking…' : 'Check connection'}</Button>}
            <SaveBar saving={busy === 'save'} disabled={!canSave || !!busy} error={error} onSave={() => void run('save')} />
          </div>
        </div>
      </Card>
    </>
  );
}
