// Settings → Workflow: node canvas (n8n-style). One block per step, joined by lines; "Get the entry data" splits into
// the Web Search and Database Search branches, which join again at "CV generation". Each block shows its status dot
// (green ready, yellow not aligned with other settings, orange needs setting up, red needs fixing) and a settings
// button that opens its pop-up.
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, Icon, Modal, PageHeader } from '@gatecrasher/design';
import { JOB_SOURCE_OPTIONS, type AiConnectorInfo, type JobSource } from '@gatecrasher/scripts/contracts';
import { api, type WorkflowSettingsBundle } from '../../../lib/api';
import { useAiConnector } from '../hooks/useAiConnector';
import { Hint, OptionSelect } from './common';
import { ApplyForm, CandidateDataForm, CreateAccountForm, EntryDataForm, FormFieldsForm, PdfCvForm, TextSettingForm } from './StepForms';

type Tone = 'ok' | 'align' | 'setup' | 'fix';
interface Status { tone: Tone; text: string }

const TONE_LABEL: Record<Tone, string> = { ok: 'Ready', align: 'Not aligned', setup: 'Needs setting up', fix: 'Needs fixing' };

type NodeId = 'entry' | 'webSearch' | 'webVerify' | 'dbSearch' | 'dbFilter' | 'dbVerify' | 'cv' | 'account' | 'form' | 'apply';
type Branch = 'web' | 'db';

interface NodeDef {
  id: NodeId;
  num: string;
  name: string;
  x: number;
  y: number;
  branch?: Branch;
  wide?: boolean;
}

const W = 190;
const H = 84;
const TOP = 50;
const MID = 170;
const BOTTOM = 290;

const NODES: NodeDef[] = [
  { id: 'entry', num: '1', name: 'Get the entry data', x: 40, y: MID },
  { id: 'webSearch', num: '2.1.1', name: 'Web search', x: 300, y: TOP, branch: 'web' },
  { id: 'webVerify', num: '2.1.2', name: 'Job verification', x: 540, y: TOP, branch: 'web' },
  { id: 'dbSearch', num: '2.2.1', name: 'Database search', x: 300, y: BOTTOM, branch: 'db' },
  { id: 'dbFilter', num: '2.2.2', name: 'Filter out unsuitable jobs', x: 540, y: BOTTOM, branch: 'db' },
  { id: 'dbVerify', num: '2.2.3', name: 'Job verification', x: 780, y: BOTTOM, branch: 'db' },
  { id: 'cv', num: '3', name: 'CV generation', x: 1040, y: MID, wide: true },
  { id: 'account', num: '4', name: 'Create an account', x: 1280, y: MID },
  { id: 'form', num: '5', name: 'Fill the application form', x: 1520, y: MID, wide: true },
  { id: 'apply', num: '6', name: 'Apply', x: 1760, y: MID },
];

const EDGES: { from: NodeId; to: NodeId; label?: string }[] = [
  { from: 'entry', to: 'webSearch', label: 'Web Search' },
  { from: 'webSearch', to: 'webVerify' },
  { from: 'webVerify', to: 'cv' },
  { from: 'entry', to: 'dbSearch', label: 'Database Search' },
  { from: 'dbSearch', to: 'dbFilter' },
  { from: 'dbFilter', to: 'dbVerify' },
  { from: 'dbVerify', to: 'cv' },
  { from: 'cv', to: 'account' },
  { from: 'account', to: 'form' },
  { from: 'form', to: 'apply' },
];

const CANVAS_W = 1760 + W + 40;
const CANVAS_H = BOTTOM + H + 50;
const byId = Object.fromEntries(NODES.map((n) => [n.id, n])) as Record<NodeId, NodeDef>;

function aiStatus(ai: AiConnectorInfo | null): Status | null {
  if (!ai || ai.status === 'missing') return { tone: 'fix', text: 'No AI connector: add one in Settings → AI connectors' };
  if (ai.status === 'invalid') return { tone: 'fix', text: 'The AI connector key was rejected' };
  if (!ai.model) return { tone: 'setup', text: 'Choose an AI model in Settings → AI connectors' };
  return null;
}

function statusOf(id: NodeId, s: WorkflowSettingsBundle, ai: AiConnectorInfo | null, mailbox: string, active: Branch): Status {
  const node = byId[id];
  if (node.branch && node.branch !== active)
    return { tone: 'align', text: `Not used: the Dashboard Job Search Process is ${active === 'web' ? 'Web Search' : 'Database Search'}` };
  const e = s.entryData;
  switch (id) {
    case 'entry':
      return Object.values(e).some(Boolean) ? { tone: 'ok', text: 'Dashboard fields selected' } : { tone: 'fix', text: 'No Dashboard field is used' };
    case 'webSearch': {
      const a = aiStatus(ai);
      if (a) return a;
      if (!ai?.webSearch) return { tone: 'setup', text: 'Turn on web search in Settings → AI connectors' };
      return { tone: 'ok', text: 'Ready' };
    }
    case 'dbFilter':
      return e.jobTitle || e.location || e.seniority || e.jobTypes
        ? { tone: 'ok', text: 'Filters by the selected Dashboard fields' }
        : { tone: 'align', text: 'No job title, location, seniority or job type used in "Get the entry data": nothing is filtered' };
    case 'cv': {
      const a = aiStatus(ai);
      if (a) return a;
      if (!Object.values(s.candidateData).some(Boolean)) return { tone: 'setup', text: "No candidate's data field selected" };
      if (!s.texts.customiseCvPrompt?.trim()) return { tone: 'setup', text: 'The CV prompt is empty' };
      return { tone: 'ok', text: 'Ready' };
    }
    case 'account':
      if (!s.createAccount.enabled) return { tone: 'align', text: 'Turned off: sign-up walls ask you for help' };
      if (!s.createAccount.email && !mailbox) return { tone: 'setup', text: 'Set the account email address' };
      if (!s.createAccount.generatePassword && !s.createAccount.hasPassword) return { tone: 'setup', text: 'Set the account password' };
      if (!mailbox) return { tone: 'align', text: 'No mailbox: email verification will ask you for help' };
      return { tone: 'ok', text: 'Ready (only runs behind a sign-up wall)' };
    case 'form': {
      const a = aiStatus(ai);
      if (a) return a;
      if (!s.texts.applyFormPrompt?.trim()) return { tone: 'setup', text: 'The AI prompt is empty' };
      return { tone: 'ok', text: 'Ready' };
    }
    case 'apply':
      if (s.apply.emailApply && !mailbox) return { tone: 'align', text: 'No mailbox: applying by email is not possible' };
      return { tone: 'ok', text: s.apply.emailApply ? 'Ready (also by email)' : 'Ready' };
    default:
      return { tone: 'ok', text: 'Ready' };
  }
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="gc-substep">
      <h3 className="gc-eyebrow">{title}</h3>
      {children}
    </div>
  );
}

function Edge({ from, to, label, active }: { from: NodeDef; to: NodeDef; label?: string | undefined; active: boolean }) {
  const x1 = from.x + W;
  const y1 = from.y + H / 2;
  const x2 = to.x;
  const y2 = to.y + H / 2;
  const dx = Math.max(40, (x2 - x1) / 2);
  const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
  return (
    <g className={`gc-flow-edge ${active ? '' : 'gc-flow-edge--off'}`}>
      <path d={d} />
      <circle cx={x1} cy={y1} r={5} />
      <polygon points={`${x2 - 8},${y2 - 5} ${x2},${y2} ${x2 - 8},${y2 + 5}`} />
      {label && (
        <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 + (y2 < y1 ? -10 : 18)} textAnchor="middle">{label}</text>
      )}
    </g>
  );
}

export function WorkflowSettings() {
  const [settings, setSettings] = useState<WorkflowSettingsBundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<NodeId | null>(null);
  const [mailbox, setMailbox] = useState('');
  const [ai] = useAiConnector();

  useEffect(() => {
    api.settings.workflow().then(setSettings, (e: Error) => setError(e.message));
    api.settings.email().then((i) => setMailbox(i.hasPassword ? i.email : ''), () => undefined);
  }, []);

  const header = <PageHeader title="Workflow" description="How the app finds jobs, generates CVs and applies." actions={<Link to=".." relative="path" className="gc-btn"><Icon name="back" />Back</Link>} />;
  if (!settings) return <>{header}<EmptyState>{error ?? 'Loading…'}</EmptyState></>;

  const s = settings;
  const active: Branch = s.searchProcess === 'database' ? 'db' : 'web';
  const onSaved = (patch: Partial<WorkflowSettingsBundle>) => {
    keepOpen(patch);
    setOpen(null);
  };
  function keepOpen(patch: Partial<WorkflowSettingsBundle>) {
    setSettings((prev) => (prev ? { ...prev, ...patch } : prev));
  }
  const changeSource = async (source: JobSource) => {
    setSettings({ ...s, jobSource: source });
    setSettings({ ...s, jobSource: await api.settings.saveJobSource(source) });
  };
  const props = { settings: s, onSaved, ai };
  const whereToLook = <OptionSelect label="Where to look" value={s.jobSource} options={JOB_SOURCE_OPTIONS} onChange={(v) => void changeSource(v)} />;
  const branchNote = (b: Branch) =>
    b !== active && <Hint>This branch is not used now: the Job Search Process is chosen on the Dashboard.</Hint>;

  const body = (id: NodeId): ReactNode => {
    switch (id) {
      case 'entry':
        return <EntryDataForm {...props} />;
      case 'webSearch':
        return (
          <div className="gc-stack">
            {branchNote('web')}
            {whereToLook}
            <TextSettingForm {...props} onSaved={keepOpen} setting="searchQuery" label="Web search query" rows={4} code />
          </div>
        );
      case 'webVerify':
      case 'dbVerify':
        return (
          <div className="gc-stack">
            {branchNote(id === 'webVerify' ? 'web' : 'db')}
            <p className="gc-muted" style={{ margin: 0 }}>Opens each job advert in the Browser tab and keeps it only if the page loads with no errors.</p>
            <p className="gc-muted" style={{ margin: 0 }}>No settings.</p>
          </div>
        );
      case 'dbSearch':
        return (
          <div className="gc-stack">
            {branchNote('db')}
            {whereToLook}
            <Hint>Uses the stored job links of every non-frozen Database entry of the "Where to look" type. <Link to="/app/database">Open the Database</Link></Hint>
          </div>
        );
      case 'dbFilter':
        return (
          <div className="gc-stack">
            {branchNote('db')}
            <p className="gc-muted" style={{ margin: 0 }}>Script only, no AI: keeps a page only if it matches the job title, location, seniority and job type used in "Get the entry data".</p>
            <Hint>Choose the fields in "Get the entry data".</Hint>
          </div>
        );
      case 'cv':
        return (
          <div className="gc-stack" style={{ gap: 20 }}>
            <Section title="Get candidate's data"><CandidateDataForm {...props} onSaved={keepOpen} /></Section>
            <Section title="Customise the CV">
              <TextSettingForm
                {...props}
                onSaved={keepOpen}
                setting="customiseCvPrompt"
                label="AI prompt"
                rows={18}
                hint="Prompt the AI uses to write a 1-2 page CV for each job. Filled in automatically: {JOB_DESCRIPTION} from the job advert page, {CANDIDATE_DATA} = CV tab fields ticked in 'Get candidate's data', {CAREER_CHANGE_MODE} from the CV tab, {TODAY} = today's date."
              />
            </Section>
            <Section title="PDF CV"><PdfCvForm {...props} onSaved={keepOpen} /></Section>
          </div>
        );
      case 'account':
        return <CreateAccountForm {...props} mailbox={mailbox} />;
      case 'form':
        return <FormFieldsForm {...props} />;
      case 'apply':
        return <ApplyForm {...props} mailbox={mailbox} />;
    }
  };

  const openNode = open ? byId[open] : null;

  return (
    <>
      {header}
      <div className="gc-flow-legend">
        {(Object.keys(TONE_LABEL) as Tone[]).map((t) => (
          <span key={t} className="gc-status"><span className={`gc-flow-dot gc-flow-dot--${t}`} />{TONE_LABEL[t]}</span>
        ))}
      </div>
      <div className="gc-flow-canvas">
        <div className="gc-flow-board" style={{ width: CANVAS_W, height: CANVAS_H }}>
          <svg className="gc-flow-edges" width={CANVAS_W} height={CANVAS_H}>
            {EDGES.map((e) => {
              const from = byId[e.from];
              const to = byId[e.to];
              const branch = from.branch ?? to.branch;
              return <Edge key={`${e.from}-${e.to}`} from={from} to={to} label={e.label} active={!branch || branch === active} />;
            })}
          </svg>
          {NODES.map((n) => {
            const st = statusOf(n.id, s, ai, mailbox, active);
            const off = !!n.branch && n.branch !== active;
            return (
              <div
                key={n.id}
                className={`gc-flow-node ${off ? 'gc-flow-node--off' : ''}`}
                style={{ left: n.x, top: n.y, width: W, height: H }}
                onDoubleClick={() => setOpen(n.id)}
              >
                <div className="gc-flow-node__head">
                  <span className="gc-flow-node__num">{n.num}</span>
                  <span className={`gc-flow-dot gc-flow-dot--${st.tone}`} title={`${TONE_LABEL[st.tone]}: ${st.text}`} />
                  <button type="button" className="gc-icon-btn gc-flow-node__gear" onClick={() => setOpen(n.id)} aria-label={`Settings: ${n.name}`} title="Step settings">⚙</button>
                </div>
                <div className="gc-flow-node__name">{n.name}</div>
                <div className="gc-flow-node__status" title={st.text}>{st.text}</div>
              </div>
            );
          })}
        </div>
      </div>

      {openNode && (
        <Modal title={`${openNode.num}. ${openNode.name}`} onClose={() => setOpen(null)} wide={!!openNode.wide}>
          {body(openNode.id)}
        </Modal>
      )}
    </>
  );
}
