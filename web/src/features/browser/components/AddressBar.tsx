// Browser toolbar: back / forward / reload / home + editable address field. A domain opens the site, anything
// else searches Google. Ported from Job Spammer ui/features/browser/AddressBar.tsx.
import { useEffect, useState } from 'react';
import { Button, Icon } from '@gatecrasher/design';
import { api } from '../../../lib/api';
import { useLabels } from '../../../lib/ui';

function normalize(input: string): string {
  const v = input.trim();
  if (/^https?:\/\//i.test(v)) return v;
  if (/^[\w-]+(\.[\w-]+)+/.test(v)) return `https://${v}`;
  return `https://www.google.com/search?q=${encodeURIComponent(v)}`;
}

const iconBtn = { padding: '0 12px' };

export function AddressBar({ url, loading }: { url: string; loading: boolean }) {
  const [draft, setDraft] = useState(url);
  const [editing, setEditing] = useState(false);
  const L = useLabels('browser');
  useEffect(() => {
    if (!editing) setDraft(url);
  }, [url, editing]);

  const go = () => {
    if (!draft.trim()) return;
    setEditing(false);
    void api.browser.navigate(normalize(draft)).catch(() => undefined);
  };

  return (
    <div className="gc-row" style={{ gap: 8, marginBottom: 12 }}>
      <span className="gc-row" style={{ gap: 0 }}>
        <Button variant="ghost" aria-label={L.back} style={iconBtn} onClick={() => void api.browser.back()}><Icon name="back" /></Button>
        <Button variant="ghost" aria-label={L.forward} style={iconBtn} onClick={() => void api.browser.forward()}><Icon name="forward" /></Button>
        <Button variant="ghost" aria-label={L.reload} style={{ ...iconBtn, opacity: loading ? 0.5 : 1 }} onClick={() => void api.browser.reload()}>
          <Icon name="reload" />
        </Button>
        <Button variant="ghost" aria-label={L.home} style={iconBtn} onClick={() => void api.browser.home()}><Icon name="home" /></Button>
      </span>
      <input
        className="gc-input"
        placeholder={L.addressPlaceholder}
        value={draft}
        onChange={(e) => (setEditing(true), setDraft(e.target.value))}
        onBlur={() => setEditing(false)}
        onKeyDown={(e) => e.key === 'Enter' && go()}
        style={{ flex: '1 1 200px', width: 'auto' }}
      />
      <Button onClick={go}>{L.go}</Button>
    </div>
  );
}
