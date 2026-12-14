// Admin → UI: every page users can see. Left: the page list. Right: the page's settings — hide/show (not Home, Sign in or
// the header/footer), its blocks (website pages), pricing plans, header/footer, or every text label (sign-in and app pages).
import { useEffect, useMemo, useState } from 'react';
import { Button, Card, EmptyState, PageHeader, Switch } from '@gatecrasher/design';
import {
  UI_BLOCK_DEFAULTS,
  UI_BLOCK_LABELS,
  UI_LABELS,
  UI_PAGES,
  newBlockId,
  uiPageContent,
  type UiBlock,
  type UiBlockType,
  type UiConfig,
  type UiPageDef,
  type UiPageGroup,
  type UiPageId,
} from '@gatecrasher/scripts/contracts';
import { adminApi } from '../adminApi';
import { Fields, MoveButtons, move, tidy } from './Fields';
import { BLOCK_FIELDS, LAYOUT_FIELDS, PRICING_FIELDS } from './schemas';

type Obj = Record<string, unknown>;
const GROUPS: UiPageGroup[] = ['Website', 'Sign-in', 'App', 'Settings'];
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** "criteriaTitle" → "Criteria title". */
const humanize = (k: string) => {
  const s = k.replace(/([A-Z])/g, ' $1').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** A block's line in the list: its type and title. */
function blockTitle(b: UiBlock): string {
  const r = b as unknown as Obj;
  const text = [r.title, r.text, r.pill, r.eyebrow].find((v) => typeof v === 'string' && v.trim());
  return typeof text === 'string' ? text : '';
}

function BlocksEditor({ blocks, onChange }: { blocks: UiBlock[]; onChange: (b: UiBlock[]) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [type, setType] = useState<UiBlockType>('text');
  const set = (i: number, b: UiBlock) => onChange(blocks.map((x, j) => (j === i ? b : x)));

  const add = () => {
    const b = { ...structuredClone(UI_BLOCK_DEFAULTS[type]), id: newBlockId(), type, hidden: false } as unknown as UiBlock;
    onChange([...blocks, b]);
    setOpen(b.id);
  };

  return (
    <div className="gc-stack" style={{ gap: 8 }}>
      {blocks.length === 0 && <EmptyState>No blocks. Add one below.</EmptyState>}
      {blocks.map((b, i) => (
        <div key={b.id} className={`admin-block${b.hidden ? ' admin-block--hidden' : ''}`}>
          <div className="admin-block__head">
            <button type="button" className="admin-block__title" onClick={() => setOpen(open === b.id ? null : b.id)} aria-expanded={open === b.id}>
              <span className="admin-block__type">{open === b.id ? '▾' : '▸'} {UI_BLOCK_LABELS[b.type]}</span>
              {blockTitle(b)}
            </button>
            {b.hidden && <span className="admin-ui__tag">Hidden</span>}
            <button type="button" className="admin-mini" onClick={() => set(i, { ...b, hidden: !b.hidden })}>{b.hidden ? 'Show' : 'Hide'}</button>
            <MoveButtons
              i={i}
              n={blocks.length}
              onMove={(to) => onChange(move(blocks, i, to))}
              onRemove={() => { if (confirm(`Remove the "${UI_BLOCK_LABELS[b.type]}" block?`)) onChange(blocks.filter((_, j) => j !== i)); }}
            />
          </div>
          {open === b.id && (
            <div className="admin-block__body">
              <Fields fields={BLOCK_FIELDS[b.type]} value={b as unknown as Obj} onChange={(v) => set(i, v as unknown as UiBlock)} />
            </div>
          )}
        </div>
      ))}
      <div className="gc-row" style={{ gap: 8, marginTop: 8 }}>
        <select className="gc-select" style={{ width: 'auto' }} value={type} onChange={(e) => setType(e.target.value as UiBlockType)} aria-label="Block type">
          {(Object.keys(UI_BLOCK_LABELS) as UiBlockType[]).map((k) => <option key={k} value={k}>{UI_BLOCK_LABELS[k]}</option>)}
        </select>
        <Button onClick={add}>+ Add block</Button>
      </div>
    </div>
  );
}

function LabelsEditor({ page, labels, onChange }: { page: keyof typeof UI_LABELS; labels: Record<string, string>; onChange: (l: Record<string, string>) => void }) {
  const [q, setQ] = useState('');
  const defaults = UI_LABELS[page] as Record<string, string>;
  const keys = Object.keys(defaults).filter((k) => {
    const s = q.trim().toLowerCase();
    return !s || k.toLowerCase().includes(s) || (labels[k] ?? '').toLowerCase().includes(s) || (defaults[k] ?? '').toLowerCase().includes(s);
  });
  return (
    <div className="gc-stack" style={{ gap: 8 }}>
      <input className="gc-input" placeholder="Search texts…" value={q} onChange={(e) => setQ(e.target.value)} />
      <p className="gc-hint" style={{ margin: 0 }}>Words in {'{curly brackets}'} are filled in by the page (numbers, names, dates). Keep them where you want the value to appear.</p>
      <div>
        {keys.map((k) => {
          const value = labels[k] ?? '';
          const def = defaults[k] ?? '';
          const long = def.length > 70 || value.length > 70;
          return (
            <div key={k} className="admin-label-row">
              <span className="admin-label-row__key">{humanize(k)}</span>
              <div>
                {long ? (
                  <textarea className="gc-textarea" rows={3} value={value} onChange={(e) => onChange({ ...labels, [k]: e.target.value })} aria-label={humanize(k)} />
                ) : (
                  <input className="gc-input" value={value} onChange={(e) => onChange({ ...labels, [k]: e.target.value })} aria-label={humanize(k)} />
                )}
                {value !== def && (
                  <div className="admin-label-row__default">
                    Default: {def || '(empty)'} · <button type="button" className="gc-link-btn" onClick={() => onChange({ ...labels, [k]: def })}>Use default</button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {!keys.length && <EmptyState>No texts match.</EmptyState>}
      </div>
    </div>
  );
}

function PageEditor({ page, config, onSaved }: { page: UiPageDef; config: UiConfig; onSaved: (c: UiConfig) => void }) {
  const id = page.id as UiPageId;
  const saved = useMemo(() => uiPageContent(config, id), [config, id]);
  const [draft, setDraft] = useState<Obj>(() => structuredClone(saved));
  const [busy, setBusy] = useState<'save' | 'hide' | 'reset' | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const hidden = config.hidden.includes(id);
  const dirty = JSON.stringify(tidy(draft)) !== JSON.stringify(tidy(saved));

  // Reload the draft only when the saved content changes (not when just the hidden flag does).
  const savedKey = JSON.stringify(saved);
  useEffect(() => setDraft(structuredClone(saved)), [savedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (what: 'save' | 'hide' | 'reset', body: { hidden: boolean; content?: unknown }, done: string) => {
    setBusy(what);
    setMsg(null);
    try {
      onSaved(await adminApi.saveUiPage(id, body));
      setMsg({ ok: true, text: done });
    } catch (e) {
      setMsg({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  };

  const save = () => run('save', { hidden, content: tidy(draft) }, 'Saved. Users see the change on their next page load.');
  const toggleHidden = (hide: boolean) => run('hide', { hidden: hide }, hide ? 'Page hidden from users.' : 'Page visible to users.');
  const reset = () => {
    if (confirm(`Reset all content of "${page.label}" to the original? Your edits on this page are lost.`)) void run('reset', { hidden, content: null }, 'Reset to the original content.');
  };

  return (
    <div className="gc-stack" style={{ gap: 16 }}>
      <PageHeader
        title={page.label}
        description={page.path ? `Page address: ${page.path}` : 'Shown on every website page.'}
        actions={<a className="gc-btn" href={page.path || '/'} target="_blank" rel="noopener noreferrer">View page ↗</a>}
      />

      {page.hideable && (
        <Card>
          <Switch
            label={hidden ? 'Hidden from users' : 'Visible to users'}
            hint={hidden ? 'Users cannot open this page: links to it are removed, its address redirects away and its data is blocked.' : 'Turn off to hide this page from every user.'}
            checked={!hidden}
            disabled={busy !== null}
            onChange={(e) => void toggleHidden(!e.target.checked)}
          />
        </Card>
      )}

      {page.kind === 'blocks' && (
        <Card title="Blocks" description="The page's sections, top to bottom. Click a block to edit it.">
          <BlocksEditor blocks={(draft.blocks as UiBlock[]) ?? []} onChange={(blocks) => setDraft({ ...draft, blocks })} />
        </Card>
      )}

      {id === 'pricing' && (
        <Card title="Pricing plans" description="Used on the Pricing page and the pricing section of the Home page.">
          <Fields fields={PRICING_FIELDS} value={(draft.pricing as Obj) ?? {}} onChange={(pricing) => setDraft({ ...draft, pricing })} />
        </Card>
      )}

      {page.kind === 'layout' && (
        <Card title="Header & footer" description="Links to hidden pages are left out automatically.">
          <Fields fields={LAYOUT_FIELDS} value={(draft.layout as Obj) ?? {}} onChange={(layout) => setDraft({ ...draft, layout })} />
        </Card>
      )}

      {page.kind === 'labels' && (
        <Card title="Texts" description={`Every text on this page${page.group === 'App' && id !== 'changePassword' ? ', including its name in the sidebar ("Nav")' : ''}.`}>
          <LabelsEditor page={id as keyof typeof UI_LABELS} labels={(draft.labels as Record<string, string>) ?? {}} onChange={(labels) => setDraft({ ...draft, labels })} />
        </Card>
      )}

      <div className="admin-ui__bar">
        {msg && <span className={msg.ok ? 'gc-text--success' : 'gc-error-text'} style={{ marginRight: 'auto' }}>{msg.text}</span>}
        {dirty && <span className="gc-muted">Unsaved changes</span>}
        <Button onClick={reset} disabled={busy !== null}>Reset to original</Button>
        <Button onClick={() => setDraft(structuredClone(saved))} disabled={!dirty || busy !== null}>Discard</Button>
        <Button variant="primary" onClick={() => void save()} disabled={!dirty || busy !== null}>{busy === 'save' ? 'Saving…' : 'Save'}</Button>
      </div>
    </div>
  );
}

export function AdminUiPage() {
  const [config, setConfig] = useState<UiConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<UiPageId>('home');

  useEffect(() => {
    adminApi.ui().then(setConfig, (e: unknown) => setError(errText(e)));
  }, []);

  const page = UI_PAGES.find((p) => p.id === selected)!;

  return (
    <div className="gc-stack">
      {error && <p className="gc-alert gc-alert--danger">{error}</p>}
      {!config ? (
        !error && <Card><EmptyState>Loading…</EmptyState></Card>
      ) : (
        <div className="admin-ui">
          <nav className="admin-ui__list" aria-label="Pages">
            {GROUPS.map((g) => (
              <div key={g}>
                <div className="admin-ui__group">{g}</div>
                {UI_PAGES.filter((p) => p.group === g).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`admin-ui__item${p.id === selected ? ' admin-ui__item--active' : ''}`}
                    onClick={() => setSelected(p.id)}
                  >
                    <span>{p.label}</span>
                    {config.hidden.includes(p.id) && <span className="admin-ui__tag">Hidden</span>}
                  </button>
                ))}
              </div>
            ))}
          </nav>
          <PageEditor key={selected} page={page} config={config} onSaved={setConfig} />
        </div>
      )}
    </div>
  );
}
