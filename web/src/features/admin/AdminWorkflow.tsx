// Admin → Workflow: a copy of the user's Settings → Workflow canvas with every step. Step settings come later.
import { useState } from 'react';
import { EmptyState, Modal, PageHeader, Tabs } from '@gatecrasher/design';
import { ENTRY_FIELD_OPTIONS } from '@gatecrasher/scripts/contracts';
import { FieldsSettings, ScriptsPanel, VerifySettings, WebSearchSettings } from './StepPanels';

type NodeId = 'entry' | 'webSearch' | 'webVerify' | 'dbSearch' | 'dbFilter' | 'dbVerify' | 'cv' | 'account' | 'form' | 'apply';

interface NodeDef {
  id: NodeId;
  num: string;
  name: string;
  x: number;
  y: number;
  wide?: boolean;
  about: string;
}

const W = 190;
const H = 84;
const TOP = 50;
const MID = 170;
const BOTTOM = 290;

const NODES: NodeDef[] = [
  { id: 'entry', num: '1', name: 'Get the entry data', x: 40, y: MID, about: 'Takes the search criteria from the Dashboard fields.' },
  { id: 'webSearch', num: '2.1.1', name: 'Web search', x: 300, y: TOP, about: 'AI finds the companies; a script scans their websites for job pages.' },
  { id: 'webVerify', num: '2.1.2', name: 'Job verification', x: 540, y: TOP, about: 'Opens each job page in the Browser tab; keeps it only if it loads, is a job advert and has an apply form, Apply button or apply email.' },
  { id: 'dbSearch', num: '2.2.1', name: 'Database search', x: 300, y: BOTTOM, about: 'Uses the stored job links of every non-frozen Database entry.' },
  { id: 'dbFilter', num: '2.2.2', name: 'Filter out unsuitable jobs', x: 540, y: BOTTOM, about: 'Script only, no AI: keeps a page only if it matches the job title, location, seniority and job type.' },
  { id: 'dbVerify', num: '2.2.3', name: 'Job verification', x: 780, y: BOTTOM, about: 'Opens each job page in the Browser tab; keeps it only if it loads, is a job advert and has an apply form, Apply button or apply email.' },
  { id: 'cv', num: '3', name: 'CV generation', x: 1040, y: MID, wide: true, about: "Gets the candidate's data, customises the CV with AI and makes the PDF CV." },
  { id: 'account', num: '4', name: 'Create an account', x: 1280, y: MID, about: 'Creates an account on the job site, only behind a sign-up wall.' },
  { id: 'form', num: '5', name: 'Fill the application form', x: 1520, y: MID, wide: true, about: 'Fills the application form with AI.' },
  { id: 'apply', num: '6', name: 'Apply', x: 1760, y: MID, about: 'Submits the application, also by email.' },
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

const STEP_TABS = ['Description', 'Settings', 'Scripts'];

/** Full Description tab text, where written. */
const DESCRIPTIONS: Partial<Record<NodeId, string[]>> = {
  entry: [
    'The first step of every workflow run. It collects the search criteria the user entered on their Dashboard and prepares them for the rest of the workflow.',
    'Where the data comes from: the Dashboard fields the user filled in before pressing Start. Each queued job title runs its own workflow, so this step runs once per job title.',
    'What data it is: Job title, Location, Company name (a list of companies), Job type (e.g. full-time, part-time), Seniority level and Business sector. A field is used only if it is ticked here in Settings and also ticked by the user in their own Settings → Workflow; an unused or empty field becomes "any".',
    'What it is used for: the values fill the {JOB_TITLE}, {LOCATION}, {COMPANIES}, {JOB_TYPE}, {SENIORITY}, {SECTOR} and {COMPANY_COUNT} placeholders in the AI prompts and the web search query (Web search branch), and become plain lists the Database search branch uses to filter out unsuitable jobs by job title, location, job type, seniority and sector.',
  ],
  webSearch: [
    'The first step of the Web search branch. It finds the companies most likely to hire the candidate, then scans their websites for job pages.',
    'Find the companies: one AI call per run. The prompt (Settings) is filled with the entry data — job title of this run, location, seniority level, job type, business sector and the number of companies to find. The answer is forced to a fixed JSON format: each company\'s name and domain, nothing else. With the Web search tick box on, the AI may search the web for this call. If the user named companies in the Dashboard "Company name" field, the AI finds those companies\' domains instead.',
    'Scan the websites (script, no AI, no limits): one company after another, one page after another. It starts from the home page, common careers pages (/careers, /jobs, careers. and jobs. subdomains) and the sitemaps, then reads every page — plain download, or the Browser tab for pages built by JavaScript (also clicking "Next" / "Load more") — and collects every link on the domain and its subdomains until no new link is left. Job-looking links are read first. Duplicates, files and links containing a removal word (Settings: terms, privacy, cookie…) are removed.',
    'Keyword filter: a page is kept only if it contains the job title and at least one more entry data keyword (location, seniority, job type, business sector). A company with no matching page is skipped.',
    'What it passes on: the job advert links, to 2.1.2 Job verification.',
  ],
};

const CANVAS_W = 1760 + W + 40;
const CANVAS_H = BOTTOM + H + 50;
const byId = Object.fromEntries(NODES.map((n) => [n.id, n])) as Record<NodeId, NodeDef>;

function Edge({ from, to, label }: { from: NodeDef; to: NodeDef; label?: string | undefined }) {
  const x1 = from.x + W;
  const y1 = from.y + H / 2;
  const x2 = to.x;
  const y2 = to.y + H / 2;
  const dx = Math.max(40, (x2 - x1) / 2);
  const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
  return (
    <g className="gc-flow-edge">
      <path d={d} />
      <circle cx={x1} cy={y1} r={5} />
      <polygon points={`${x2 - 8},${y2 - 5} ${x2},${y2} ${x2 - 8},${y2 + 5}`} />
      {label && <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 + (y2 < y1 ? -10 : 18)} textAnchor="middle">{label}</text>}
    </g>
  );
}

export function AdminWorkflowPage() {
  const [open, setOpen] = useState<NodeId | null>(null);
  const [tab, setTab] = useState(STEP_TABS[0]!);
  const openNode = open ? byId[open] : null;
  const openStep = (id: NodeId) => { setTab(STEP_TABS[0]!); setOpen(id); };
  return (
    <>
      <PageHeader title="Workflow" description="How the app finds jobs, generates CVs and applies." />
      <div className="gc-flow-canvas">
        <div className="gc-flow-board" style={{ width: CANVAS_W, height: CANVAS_H }}>
          <svg className="gc-flow-edges" width={CANVAS_W} height={CANVAS_H}>
            {EDGES.map((e) => <Edge key={`${e.from}-${e.to}`} from={byId[e.from]} to={byId[e.to]} label={e.label} />)}
          </svg>
          {NODES.map((n) => (
            <div key={n.id} className="gc-flow-node" style={{ left: n.x, top: n.y, width: W, height: H }} onDoubleClick={() => openStep(n.id)}>
              <div className="gc-flow-node__head">
                <span className="gc-flow-node__num">{n.num}</span>
                <button type="button" className="gc-icon-btn gc-flow-node__gear" onClick={() => openStep(n.id)} aria-label={`Settings: ${n.name}`} title="Step settings">⚙</button>
              </div>
              <div className="gc-flow-node__name">{n.name}</div>
              <div className="gc-flow-node__status" title={n.about}>{n.about}</div>
            </div>
          ))}
        </div>
      </div>
      {openNode && (
        <Modal title={`${openNode.num}. ${openNode.name}`} onClose={() => setOpen(null)} wide={!!openNode.wide}>
          <div className="gc-stack">
            <Tabs tabs={STEP_TABS} active={tab} onChange={setTab} />
            {tab === 'Description' && (DESCRIPTIONS[openNode.id] ?? [openNode.about]).map((p, i) => <p key={i} style={{ margin: 0 }}>{p}</p>)}
            {tab === 'Settings' && (openNode.id === 'entry'
              ? <FieldsSettings step="entry" options={ENTRY_FIELD_OPTIONS} intro="Ticked Dashboard fields are used as the entry data in every user's workflow." />
              : openNode.id === 'webSearch' ? <WebSearchSettings />
              : openNode.id === 'webVerify' || openNode.id === 'dbVerify' ? <VerifySettings />
              : <EmptyState>No settings yet.</EmptyState>)}
            {tab === 'Scripts' && (openNode.id === 'entry' || openNode.id === 'webSearch' ? <ScriptsPanel step={openNode.id} />
              : openNode.id === 'webVerify' || openNode.id === 'dbVerify' ? <ScriptsPanel step="verify" />
              : <EmptyState>No scripts yet.</EmptyState>)}
          </div>
        </Modal>
      )}
    </>
  );
}
