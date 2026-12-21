// Extension tab: install and connect the Gatecrasher Chrome extension, how to use it, and the answers it fills into
// application forms (saved in user_settings.extension_answers; the extension reads them with the CV from Supabase).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, EmptyState, Icon, PageHeader, TextArea, TextField } from '@gatecrasher/design';
import { EXTENSION_ANSWER_FIELDS, type ExtensionAnswers } from '@gatecrasher/scripts/contracts';
import { apiFetch } from '../../lib/api';
import { env } from '../../lib/env';
import { fill, useLabels } from '../../lib/ui';
import { CvUpload } from '../cv/components/CvUpload';

const SHORTCUT = navigator.platform.toLowerCase().includes('mac') ? '⌥⇧F (Option+Shift+F)' : 'Alt+Shift+F';
/** The extension's content script marks this site's pages so the page knows it is installed. */
const installed = () => document.documentElement.dataset.gatecrasherExtension === '1';
const CONNECT_TIMEOUT_MS = 15_000;

/** Sends the one-time sign-in token to the extension (its content script on this page) and waits for its answer. */
function handOff(tokenHash: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { window.removeEventListener('message', onMessage); reject(new Error('timeout')); }, CONNECT_TIMEOUT_MS);
    function onMessage(e: MessageEvent) {
      const d = e.data as { source?: string; type?: string; ok?: boolean; error?: string } | null;
      if (e.source !== window || d?.source !== 'gatecrasher-extension' || d.type !== 'connected') return;
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      if (d.ok) resolve();
      else reject(new Error(d.error || 'Could not connect'));
    }
    window.addEventListener('message', onMessage);
    window.postMessage(
      { source: 'gatecrasher-site', type: 'connect', tokenHash, supabaseUrl: env.supabaseUrl, publishableKey: env.supabasePublishableKey, apiBase: window.location.origin },
      window.location.origin,
    );
  });
}

function ConnectCard() {
  const L = useLabels('extension');
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const connect = async () => {
    setError(null);
    if (!installed()) return setError(L.notInstalled);
    setState('busy');
    try {
      const { tokenHash } = await apiFetch<{ tokenHash: string }>('/extension/connect', { method: 'POST', body: '{}' });
      await handOff(tokenHash);
      setState('done');
    } catch (e) {
      setError(e instanceof Error && e.message !== 'timeout' ? e.message : L.notInstalled);
      setState('idle');
    }
  };
  return (
    <Card>
      <div className="gc-stack">
        <h2 style={{ margin: 0 }}>{L.installTitle}</h2>
        <p className="gc-muted" style={{ margin: 0, whiteSpace: 'pre-line' }}>{L.installSteps}</p>
        <div><a className="gc-btn" href="/api/extension/download" download><Icon name="extension" />{L.download}</a></div>
        <h2 style={{ margin: '8px 0 0' }}>{L.connectTitle}</h2>
        <p className="gc-muted" style={{ margin: 0 }}>{L.connectText}</p>
        <div className="gc-row" style={{ gap: 12, flexWrap: 'wrap' }}>
          <Button variant="primary" onClick={() => void connect()} disabled={state === 'busy'}>{state === 'busy' ? L.connecting : L.connect}</Button>
          {state === 'done' && <span className="gc-text--success">{L.connected}</span>}
          {error && <span className="gc-error-text">{error}</span>}
        </div>
      </div>
    </Card>
  );
}

function AnswersCard() {
  const L = useLabels('extension');
  const [answers, setAnswers] = useState<ExtensionAnswers | null>(null);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    apiFetch<ExtensionAnswers>('/extension/answers').then(setAnswers, (e: Error) => setError(e.message));
  }, []);
  if (!answers) return <EmptyState>{error ?? L.loading}</EmptyState>;

  const change = (next: ExtensionAnswers) => { setAnswers(next); setState('idle'); };
  const setCustom = (i: number, patch: Partial<ExtensionAnswers['custom'][number]>) =>
    change({ ...answers, custom: answers.custom.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const save = async () => {
    setState('saving');
    setError(null);
    try {
      const saved = await apiFetch<ExtensionAnswers>('/extension/answers', { method: 'PUT', body: JSON.stringify(answers) });
      // Keep half-typed custom rows (the server drops rows without a question and an answer).
      setAnswers({ ...saved, custom: [...saved.custom, ...answers.custom.filter((c) => !c.question.trim() || !c.answer.trim())] });
      setState('saved');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState('idle');
    }
  };

  return (
    <>
      <Card>
        <div className="gc-stack">
          <h2 style={{ margin: 0 }}>{L.answersTitle}</h2>
          <p className="gc-muted" style={{ margin: 0 }}>{L.answersText} <Link to="/app/settings/personal">{L.personalLink}</Link></p>
          <div className="gc-grid-2">
            {EXTENSION_ANSWER_FIELDS.map((f) => (
              <TextField key={f.key} label={f.label} placeholder={f.placeholder} value={answers[f.key]} onChange={(e) => change({ ...answers, [f.key]: e.target.value })} />
            ))}
          </div>
        </div>
      </Card>
      <Card>
        <div className="gc-stack">
          <h2 style={{ margin: 0 }}>{L.customTitle}</h2>
          <p className="gc-muted" style={{ margin: 0 }}>{L.customText}</p>
          {answers.custom.map((c, i) => (
            <div key={i} className="gc-grid-2" style={{ alignItems: 'end' }}>
              <TextField label={L.question} value={c.question} onChange={(e) => setCustom(i, { question: e.target.value })} />
              <div className="gc-row" style={{ gap: 8, alignItems: 'flex-end' }}>
                <div style={{ flex: 1 }}><TextArea label={L.answer} rows={2} value={c.answer} onChange={(e) => setCustom(i, { answer: e.target.value })} /></div>
                <Button variant="ghost" onClick={() => change({ ...answers, custom: answers.custom.filter((_, j) => j !== i) })}>{L.remove}</Button>
              </div>
            </div>
          ))}
          <div><Button onClick={() => change({ ...answers, custom: [...answers.custom, { question: '', answer: '' }] })}><Icon name="plus" />{L.addQuestion}</Button></div>
        </div>
      </Card>
      <div className="gc-row" style={{ justifyContent: 'flex-end' }}>
        {error && <span className="gc-error-text">{error}</span>}
        {state === 'saved' && <span className="gc-text--success">{L.saved}</span>}
        <Button variant="primary" onClick={() => void save()} disabled={state === 'saving'}>{state === 'saving' ? L.saving : L.save}</Button>
      </div>
    </>
  );
}

export function ExtensionPage() {
  const L = useLabels('extension');
  return (
    <>
      <PageHeader title={L.title} description={L.description} />
      <div className="gc-stack" style={{ gap: 20 }}>
        <ConnectCard />
        <Card>
          <div className="gc-stack">
            <h2 style={{ margin: 0 }}>{L.useTitle}</h2>
            <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{fill(L.useText, { shortcut: SHORTCUT })}</p>
            <p className="gc-muted" style={{ margin: 0 }}>{L.shortcutHint}</p>
          </div>
        </Card>
        <Card>
          <div className="gc-stack">
            <h2 style={{ margin: 0 }}>Your CV</h2>
            <p className="gc-muted" style={{ margin: 0 }}>The extension attaches this file to CV / résumé upload fields. PDF or DOCX; a new upload replaces the old one.</p>
            <CvUpload onSaved={() => undefined} />
          </div>
        </Card>
        <AnswersCard />
      </div>
    </>
  );
}
