// Admin → Workflow: the workflow canvas. Each step opens Description, Settings and Scripts; the settings apply to every user's run.
import { useState, type ReactNode } from 'react';
import { Modal, PageHeader, Tabs } from '@gatecrasher/design';
import { ENTRY_FIELD_OPTIONS } from '@gatecrasher/scripts/contracts';
import { FieldsSettings, ScriptsPanel, VerifySettings, WebSearchSettings } from './StepPanels';
import { AccountSettings, ApplySettingsPanel, CvSettings, DbFilterSettings, DbSearchSettings, FormSettings } from './StepForms';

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
  { id: 'webSearch', num: '2.1.1', name: 'Web search', x: 300, y: TOP, wide: true, about: 'AI finds the companies or agencies, then browses their websites to the job adverts, or the app searches the job boards.' },
  { id: 'webVerify', num: '2.1.2', name: 'Job verification', x: 540, y: TOP, about: 'Keeps only live job adverts you can apply to, then the jobs to apply to are chosen.' },
  { id: 'dbSearch', num: '2.2.1', name: 'Database search', x: 300, y: BOTTOM, about: "Uses the stored job links of the user's non-frozen Database entries." },
  { id: 'dbFilter', num: '2.2.2', name: 'Filter out unsuitable jobs', x: 540, y: BOTTOM, about: 'Script only, no AI: keeps a page only if it matches the job title, location, seniority and job type.' },
  { id: 'dbVerify', num: '2.2.3', name: 'Job verification', x: 780, y: BOTTOM, about: 'Keeps only live job adverts you can apply to, then the jobs to apply to are chosen.' },
  { id: 'cv', num: '3', name: 'CV generation', x: 1040, y: MID, wide: true, about: "Gets the candidate's data, customises the CV with AI and makes the PDF CV." },
  { id: 'account', num: '4', name: 'Create an account', x: 1280, y: MID, wide: true, about: 'Creates an account on the job site, only behind a sign-up wall.' },
  { id: 'form', num: '5', name: 'Fill the application form', x: 1520, y: MID, wide: true, about: 'Fills the application form with AI, page by page.' },
  { id: 'apply', num: '6', name: 'Apply', x: 1760, y: MID, wide: true, about: 'Submits the application, also by email.' },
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

const VERIFY_DESCRIPTION = [
  'The last step of both search branches. It checks every job link found by the branch and keeps only the ones the user can apply to.',
  'Verification (script, no AI): each page is opened in the Browser tab. A page is kept only if it loads, is a job advert (the keyword lists in Settings) and has an apply form, an Apply button or an apply email. The job title and location of the run are looked for too. Adverts found on a job board take the employer name from the page.',
  'Choose the jobs to apply to: when the user set "Which jobs to apply to" to "Let me choose" on the Dashboard, the run pauses and shows the verified jobs; only the ticked ones go on. With "All found", every verified job goes on.',
  'What it passes on: the chosen job adverts, saved to the run report, to 3 CV generation, one job after another.',
];

/** Description tab text of each step. */
const DESCRIPTIONS: Record<NodeId, string[]> = {
  entry: [
    'The first step of every workflow run. It collects the search criteria the user entered on their Dashboard and prepares them for the rest of the workflow.',
    'Where the data comes from: the Dashboard fields the user filled in before pressing Start. Each queued job title runs its own workflow, so this step runs once per job title.',
    'What data it is: Job title, Location, Company name (a list of companies), Job type (e.g. full-time, part-time), Seniority level and Business sector. A field is used only if it is ticked here in Settings; an unused or empty field becomes "any".',
    'What it is used for: the values fill the {JOB_TITLE}, {LOCATION}, {COMPANIES}, {JOB_TYPE}, {SENIORITY}, {SECTOR} and {COMPANY_COUNT} placeholders in the AI prompts and the job board URLs (Web search branch), and become plain lists the Database search branch uses to filter out unsuitable jobs.',
    'Which branch runs: the Dashboard "Search process" option — Web Search (2.1) or Database Search (2.2).',
  ],
  webSearch: [
    'The first step of the Web search branch. What it does depends on the Dashboard "Where to look" option.',
    'Companies / Recruitment agencies — find them: one AI call per run. The prompt (Settings) is filled with the entry data. The answer is forced to a fixed JSON format: each name and domain, nothing else. With the Web search tick box on, the AI may search the web for this call. If the user named companies in the Dashboard "Company name" field, the AI finds those companies\' domains instead.',
    'Companies / Recruitment agencies — search the websites (browser + AI): one website after another, in the Browser tab. The browser opens the home page. If the page has the website\'s own job search field, the script types the job title (and the location) and presses Enter. The whole page (after JavaScript ran) goes to the AI as clean text: headings, text, image descriptions, form fields, every link and button numbered — no code or markup; links to other websites, files and removal words are not clickable. The AI answers which links are matching job adverts and which links or buttons to click next ("Load more", filters and tabs included); the browser opens or clicks the best one and keeps the other links as fallbacks. It stops when the AI says it is done, no link is left, or the most pages per website (Settings) is reached. Links to the company\'s own area on a job platform (Greenhouse, Lever, Workday…) are followed; a home page that redirects to another domain makes that domain the company\'s site too.',
    'Job boards: each enabled board in Settings is searched with its results URL (the entry data is filled in). The app reads up to the board\'s number of result pages and keeps the links that look like job adverts and whose text matches the job title. A board marked "Needs login" asks the user to log in in the Browser tab first (they can skip it).',
    'What it passes on: the job advert links, to 2.1.2 Job verification.',
  ],
  webVerify: VERIFY_DESCRIPTION,
  dbSearch: [
    'The first step of the Database search branch. No AI and no web search: it uses the job links already stored in the user\'s Database tab.',
    'Which entries: every entry of the "Where to look" type (companies, recruitment agencies or job boards) that is not frozen. Entries not synced for longer than the Settings limit are skipped. The Database tab syncs each entry\'s careers page and stores its job links.',
    'What it passes on: the stored job links (up to the Settings limit per entry), to 2.2.2 Filter.',
  ],
  dbFilter: [
    'Script only, no AI. Downloads each job link (several at once, see 2.2.1 Settings) and drops the pages that do not suit the entry data.',
    'A page is kept only if it matches every criterion ticked in Settings: the job title in its heading, the location, no other seniority level in the title, no other job type of the same group, and the business sector. A criterion the user left empty is skipped. The seniority and job type words are editable in Settings.',
    'What it passes on: the matching job pages, to 2.2.3 Job verification.',
  ],
  dbVerify: VERIFY_DESCRIPTION,
  cv: [
    'Runs once for each chosen job, after verification in both branches.',
    'Get the candidate\'s data: the CV tab fields ticked in Settings are read from the user\'s CV profile.',
    'Customise the CV: one AI call with the job advert text and the candidate\'s data (prompt, model and web search in Settings). The answer must be the CV JSON format; it is checked before use.',
    'Make the PDF CV: the customised CV is rendered to a PDF ("Fullname.pdf", or "Fullname-ID.pdf" with ID generation on) and saved in the user\'s CV tab. It is kept for the time the user chose in Settings → Applications.',
    'What it passes on: the PDF CV, to 4 Create an account and 5 Fill the application form.',
  ],
  account: [
    'Runs only when a website puts a sign-up or log-in wall in front of the application; otherwise it is skipped.',
    'The app signs up with the user\'s email and password from Settings → Applications (a unique password per site if they chose so). If an account already exists, it logs in or resets the password. The account note in Settings is added to the form prompt while this runs; the AI never sees the real password.',
    'Verification: the app waits for the verification email in the user\'s mailbox (Settings → Email Connector), the AI reads the code or link (prompt in Settings), and the app enters the code or opens the link. Without a mailbox the user is asked to help in the Browser tab.',
    'Accounts and passwords are saved in the user\'s Settings → Storage → Accounts.',
  ],
  form: [
    'Fills the application form in the Browser tab, page by page, with AI.',
    'For each page: the app reads the page text and its form fields and sends them to the AI with the candidate\'s data, the Personal Information fields ticked in Settings and the PDF CV name. The AI answers with the actions (fill, tick, choose, upload the CV, click), and the app performs them. App rules are added to every prompt; the deep read note is added when the app is stuck on a page.',
    'Job boards: for adverts found on a job board, the job board note is added. With "Apply on the board" ticked the app applies on the board when it has its own apply form; otherwise it follows the advert to the employer\'s site.',
    'The app stops after the most pages per application set in Settings.',
  ],
  apply: [
    'Submits the application: the app clicks the button that sends it and waits for the confirmation page.',
    'Apply by email: when the advert asks to apply by email (and this is on in Settings), the AI writes a cover letter email (prompt in Settings) and the app sends it with the PDF CV from the user\'s own mailbox (Settings → Email Connector, SMTP server in Settings → Applications).',
    'The result of each job (applied, failed, skipped) goes to the run report. CVs set to "Delete after application" are deleted once the application is sent.',
  ],
};

/** Settings and Scripts tab contents of each step. Both Job verification nodes share the 'verify' settings. */
const PANELS: Record<NodeId, { settings: () => ReactNode; scripts: string }> = {
  entry: { settings: () => <FieldsSettings step="entry" options={ENTRY_FIELD_OPTIONS} intro="Ticked Dashboard fields are used as the entry data in every user's workflow." />, scripts: 'entry' },
  webSearch: { settings: () => <WebSearchSettings />, scripts: 'webSearch' },
  webVerify: { settings: () => <VerifySettings />, scripts: 'verify' },
  dbSearch: { settings: () => <DbSearchSettings />, scripts: 'dbSearch' },
  dbFilter: { settings: () => <DbFilterSettings />, scripts: 'dbFilter' },
  dbVerify: { settings: () => <VerifySettings />, scripts: 'verify' },
  cv: { settings: () => <CvSettings />, scripts: 'cv' },
  account: { settings: () => <AccountSettings />, scripts: 'account' },
  form: { settings: () => <FormSettings />, scripts: 'form' },
  apply: { settings: () => <ApplySettingsPanel />, scripts: 'apply' },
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
            {tab === 'Description' && DESCRIPTIONS[openNode.id].map((p, i) => <p key={i} style={{ margin: 0 }}>{p}</p>)}
            {tab === 'Settings' && PANELS[openNode.id].settings()}
            {tab === 'Scripts' && <ScriptsPanel step={PANELS[openNode.id].scripts} />}
          </div>
        </Modal>
      )}
    </>
  );
}
