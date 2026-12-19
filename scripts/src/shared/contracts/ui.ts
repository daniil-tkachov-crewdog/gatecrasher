// Admin → UI: the content of every user-facing page and which pages are hidden. Stored per page in public.admin_settings
// (key `ui:page:<id>`), merged over the defaults below by resolveUi, served to the website by GET /api/ui.
import { PRIVACY_MD, TERMS_MD } from './ui-legal';
import { UI_LABELS, type UiLabelPage, type UiLabels } from './ui-labels';

export * from './ui-labels';

// ── Pages ────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type UiPageGroup = 'Website' | 'Sign-in' | 'App' | 'Settings';
export type UiPageKind = 'blocks' | 'layout' | 'labels';

export interface UiPageDef {
  id: string;
  label: string;
  /** Route of the page ('' = not a page of its own). */
  path: string;
  group: UiPageGroup;
  kind: UiPageKind;
  /** Can be hidden from users (Home, Sign in and the header/footer cannot). */
  hideable: boolean;
  /** API routes (after /api) blocked while the page is hidden. "METHOD /path" limits to one method; a trailing $ = exact path. */
  api: string[];
}

export const UI_PAGES = [
  { id: 'home', label: 'Home', path: '/', group: 'Website', kind: 'blocks', hideable: false, api: [] },
  { id: 'layout', label: 'Header & footer', path: '', group: 'Website', kind: 'layout', hideable: false, api: [] },
  { id: 'pricing', label: 'Pricing', path: '/pricing', group: 'Website', kind: 'blocks', hideable: true, api: [] },
  { id: 'contact', label: 'Contact us', path: '/contact', group: 'Website', kind: 'blocks', hideable: true, api: [] },
  { id: 'privacy', label: 'Privacy Policy', path: '/privacy', group: 'Website', kind: 'blocks', hideable: true, api: [] },
  { id: 'terms', label: 'Terms of Use', path: '/terms', group: 'Website', kind: 'blocks', hideable: true, api: [] },
  { id: 'signIn', label: 'Sign in / Sign up', path: '/sign-in', group: 'Sign-in', kind: 'labels', hideable: false, api: [] },
  { id: 'resetPassword', label: 'Reset password', path: '/reset-password', group: 'Sign-in', kind: 'labels', hideable: true, api: [] },
  { id: 'dashboard', label: 'Dashboard', path: '/app/dashboard', group: 'App', kind: 'labels', hideable: true, api: ['/workflow', '/settings/job-source'] },
  { id: 'extension', label: 'Extension', path: '/app/extension', group: 'App', kind: 'labels', hideable: true, api: ['/extension'] },
  { id: 'logs', label: 'Logs', path: '/app/logs', group: 'App', kind: 'labels', hideable: true, api: ['/logs'] },
  { id: 'browser', label: 'Browser', path: '/app/browser', group: 'App', kind: 'labels', hideable: true, api: ['/browser'] },
  { id: 'cv', label: 'CV', path: '/app/cv', group: 'App', kind: 'labels', hideable: true, api: ['/cv', '/account/storage/cvs'] },
  { id: 'database', label: 'Database', path: '/app/database', group: 'App', kind: 'labels', hideable: true, api: ['/database'] },
  { id: 'account', label: 'Account', path: '/app/account', group: 'App', kind: 'labels', hideable: true, api: ['/account/name', '/account/subscription', 'DELETE /account$'] },
  { id: 'changePassword', label: 'Change password', path: '/app/account/password', group: 'App', kind: 'labels', hideable: true, api: [] },
  { id: 'settings', label: 'Settings', path: '/app/settings', group: 'App', kind: 'labels', hideable: true, api: [] },
  { id: 'applications', label: 'Applications', path: '/app/settings/applications', group: 'Settings', kind: 'labels', hideable: true, api: ['/settings/applications'] },
  { id: 'email', label: 'Email Connector', path: '/app/settings/email', group: 'Settings', kind: 'labels', hideable: true, api: ['/settings/email'] },
  { id: 'personal', label: 'Personal Information', path: '/app/settings/personal', group: 'Settings', kind: 'labels', hideable: true, api: ['/account/personal-info'] },
  { id: 'storage', label: 'Storage', path: '/app/settings/storage', group: 'Settings', kind: 'labels', hideable: true, api: ['/account/storage/reports', '/account/storage/accounts'] },
] as const satisfies readonly UiPageDef[];

export type UiPageId = (typeof UI_PAGES)[number]['id'];
export const UI_PAGE_IDS = UI_PAGES.map((p) => p.id) as UiPageId[];
export const uiPage = (id: string): UiPageDef | undefined => (UI_PAGES as readonly UiPageDef[]).find((p) => p.id === id);

/** Pages built from blocks. */
export type UiBlockPage = 'home' | 'pricing' | 'contact' | 'privacy' | 'terms';
export const UI_BLOCK_PAGES: UiBlockPage[] = ['home', 'pricing', 'contact', 'privacy', 'terms'];

// ── Blocks ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface UiLink {
  label: string;
  href: string;
}

export interface UiBlockMap {
  hero: { pillTag: string; pill: string; title: string; lead: string; primary: UiLink; secondary: UiLink; ticks: string[]; demo: boolean };
  logos: { text: string; names: string[] };
  steps: {
    anchor: string;
    eyebrow: string;
    title: string;
    aside: string;
    steps: { title: string; text: string }[];
    findRows: { role: string; url: string; age: string }[];
    cvName: string;
    cvRole: string;
    cvLines: string[];
    cvNote: string;
    formRows: { label: string; value: string }[];
  };
  compare: { title: string; text: string; brand: string; colB: string; colC: string; rows: { label: string; us: string; b: string; c: string }[] };
  features: {
    anchor: string;
    eyebrow: string;
    title: string;
    liveTitle: string;
    liveText: string;
    liveUrl: string;
    logsTitle: string;
    logsText: string;
    logRows: { time: string; text: string; status: string; tone: string }[];
    cvTitle: string;
    cvText: string;
    cvStyles: string[];
    companiesTitle: string;
    companiesText: string;
    companies: string[];
    addSource: string;
    mailsTitle: string;
    mailsText: string;
    mails: { from: string; time: string; text: string; unread: boolean }[];
  };
  cards: { anchor: string; eyebrow: string; title: string; items: { title: string; text: string }[] };
  pricing: { anchor: string; eyebrow: string; title: string; text: string };
  faq: { anchor: string; eyebrow: string; title: string; text: string; link: UiLink; items: { q: string; a: string }[] };
  cta: { title: string; text: string; button: UiLink };
  text: { anchor: string; eyebrow: string; title: string; body: string };
  pricingHero: { eyebrow: string; title: string; lead: string; parts: string[] };
  plans: { note: string };
  contact: {
    eyebrow: string;
    title: string;
    lead: string;
    links: UiLink[];
    topics: string[];
    name: string;
    email: string;
    emailPlaceholder: string;
    topic: string;
    subject: string;
    message: string;
    send: string;
    thanks: string;
  };
  legal: { title: string; updated: string; onThisPage: string; body: string };
}

export type UiBlockType = keyof UiBlockMap;
export type UiBlock<T extends UiBlockType = UiBlockType> = { [K in T]: { id: string; type: K; hidden: boolean } & UiBlockMap[K] }[T];

export const UI_BLOCK_LABELS: Record<UiBlockType, string> = {
  hero: 'Hero',
  logos: 'Logo strip',
  steps: 'How it works (3 steps)',
  compare: 'Comparison table',
  features: 'Features (job search)',
  cards: 'Feature cards',
  pricing: 'Pricing section',
  faq: 'FAQ',
  cta: 'Call to action',
  text: 'Text section',
  pricingHero: 'Pricing header',
  plans: 'Pricing plans',
  contact: 'Contact form',
  legal: 'Legal document',
};

// {limit} in any text = the Free plan's monthly applications (Admin → Extension), filled in by GET /api/ui.
const homeHero: UiBlockMap['hero'] = {
  pillTag: 'New',
  pill: 'Chrome extension',
  title: 'Fill job applications in one click.',
  lead: 'Gatecrasher is a Chrome extension that fills in application forms for you: your details, your answers and your CV, in seconds. You check it, you click Apply.',
  primary: { label: 'Get the extension free', href: '/app/extension' },
  secondary: { label: 'See how it works', href: '#how' },
  ticks: ['{limit} free applications every month', 'No card required'],
  demo: true,
};

/** Default fields of each block type (also what "Add block" starts from). */
export const UI_BLOCK_DEFAULTS: { [K in UiBlockType]: UiBlockMap[K] } = {
  hero: homeHero,
  logos: { text: 'Fills the application forms companies already use', names: ['Greenhouse', 'Lever', 'Workday', 'Ashby', 'SmartRecruiters', 'Teamtailor'] },
  steps: {
    anchor: 'how',
    eyebrow: 'How it works',
    title: 'Set it up once. Apply in seconds.',
    aside: 'Save your answers and CV once. On any application form, click Autofill and Gatecrasher fills the rest.',
    steps: [
      { title: 'Install', text: 'Add the extension to Chrome and connect it to your Gatecrasher account.' },
      { title: 'Save your answers', text: 'Your details, your CV and your answers to the usual questions, saved once.' },
      { title: 'Autofill', text: 'Open an application form and click Autofill. Check the fields, then click Apply.' },
    ],
    findRows: [
      { role: 'Download the extension', url: 'gatecrasher-extension.zip', age: '10 sec' },
      { role: 'Add it to Chrome', url: 'chrome://extensions', age: '30 sec' },
      { role: 'Connect your account', url: 'Gatecrasher → Extension', age: '5 sec' },
    ],
    cvName: 'Alex Morgan',
    cvRole: 'Your saved answers',
    cvLines: ['Right to work in the UK: **Yes**', 'Notice period: **1 month**', 'Expected salary: **£55,000**'],
    cvNote: 'Saved once, used on every form',
    formRows: [
      { label: 'Full name', value: 'Alex Morgan' },
      { label: 'Email', value: 'alex.morgan@email.com' },
      { label: 'CV', value: 'Alex_Morgan_LumenLabs.pdf' },
      { label: 'Why Lumen Labs?', value: 'I have spent five years building design…' },
    ],
  },
  compare: {
    title: 'Stop typing the same answers into every form.',
    text: 'Browser autofill stops at your name and email. Gatecrasher fills the whole application, including the questions only you can answer, and attaches your CV.',
    brand: 'Gatecrasher',
    colB: 'Browser autofill',
    colC: 'Typing it yourself',
    rows: [
      { label: 'Name, email, phone', us: 'Filled', b: 'Filled', c: 'By hand' },
      { label: 'Screening questions', us: 'From your saved answers', b: 'No', c: 'By hand' },
      { label: 'Open questions', us: 'Drafted by AI for you to check', b: 'No', c: 'By hand' },
      { label: 'CV upload', us: 'Attached for you', b: 'No', c: 'By hand' },
      { label: 'Time per application', us: 'Seconds', b: 'Minutes', c: '10 to 20 minutes' },
    ],
  },
  features: {
    anchor: 'features',
    eyebrow: 'Features',
    title: 'Autopilot, with the cockpit window open.',
    liveTitle: 'Live browser view',
    liveText: 'Watch Gatecrasher work in real time. See each careers page it opens, each field it fills, and each form it submits.',
    liveUrl: 'careers.lumen.io/jobs/senior-product-designer/apply',
    logsTitle: 'Every step logged',
    logsText: 'A timestamped record of what was found, what was sent, and anything that needs your attention.',
    logRows: [
      { time: '09:41', text: 'Found 12 roles on careers.lumen.io', status: 'Done', tone: 'success' },
      { time: '09:42', text: 'Tailored CV for Senior Product Designer', status: 'Done', tone: 'success' },
      { time: '09:44', text: 'Submitted application to Lumen Labs', status: 'Done', tone: 'success' },
      { time: '09:45', text: 'Northwind form asks for a portfolio link', status: 'Needs you', tone: 'warning' },
    ],
    cvTitle: 'CVs in your style',
    cvText: 'Upload your CV or build one from scratch, pick a layout, and every tailored version keeps it.',
    cvStyles: ['Classic', 'Modern', 'Compact'],
    companiesTitle: 'Your target companies',
    companiesText: 'Add the companies you care about by URL or import a list. Gatecrasher watches their careers pages.',
    companies: ['Lumen Labs', 'Northwind', 'Halcyon Health', 'Foxglove', 'Tessellate', 'Arcadia'],
    addSource: 'Add source',
    mailsTitle: 'Replies in one place',
    mailsText: 'Connect your email and Gatecrasher matches recruiter replies to the applications they belong to.',
    mails: [
      { from: 'Lumen Labs', time: '10:12', text: 'Thanks for applying. Are you free for a call this week?', unread: true },
      { from: 'Foxglove', time: 'Yesterday', text: 'Your application for Product Designer II has been received', unread: false },
      { from: 'Tessellate', time: 'Mon', text: 'Next steps: portfolio review', unread: true },
    ],
  },
  cards: {
    anchor: 'features',
    eyebrow: 'Features',
    title: 'Everything an application form asks for.',
    items: [
      { title: 'One click, whole form', text: 'Click the toolbar icon, the Autofill button on the page or press Alt+Shift+F. Every field it can fill is filled.' },
      { title: 'Your saved answers', text: 'Right to work, notice period, salary, driving licence and your own questions, answered the same way every time.' },
      { title: 'CV attached', text: 'Your CV is uploaded to the form for you.' },
      { title: 'AI for the rest', text: "Questions your answers don't cover are drafted by AI from your CV and the job advert, for you to check." },
      { title: 'You stay in control', text: 'Green = from your answers, amber = written by AI, red = needs you. Nothing is sent until you click Apply.' },
      { title: 'Works where you apply', text: 'Company career sites and the systems behind them: Greenhouse, Lever, Workday, Ashby and more.' },
    ],
  },
  pricing: { anchor: 'pricing', eyebrow: 'Pricing', title: 'Simple pricing', text: 'Free for {limit} applications a month. Unlimited for £1.99 a month.' },
  faq: {
    anchor: 'faq',
    eyebrow: 'FAQ',
    title: 'Questions, answered.',
    text: 'Something else?',
    link: { label: 'Contact us', href: '/contact' },
    items: [
      { q: 'What counts as one application?', a: 'Each application form you submit after Gatecrasher has filled it.' },
      { q: 'Does it send applications for me?', a: 'No. Gatecrasher fills the form; you check it and click Apply yourself.' },
      { q: 'Which sites does it work on?', a: 'Most online application forms, including company career sites and systems like Greenhouse, Lever, Workday and Ashby.' },
      { q: 'What happens when I reach the free limit?', a: 'The extension stops filling until next month, or you can upgrade to Pro for unlimited applications.' },
      { q: 'Which browsers are supported?', a: 'Google Chrome and other Chromium browsers such as Edge and Brave.' },
      { q: 'Can I cancel Pro?', a: 'Yes, you can cancel any time.' },
    ],
  },
  cta: { title: 'Stop filling in forms. Start applying.', text: '{limit} free applications every month.', button: { label: 'Get the extension free', href: '/app/extension' } },
  text: { anchor: '', eyebrow: '', title: 'New section', body: 'Write your text here. Use **bold**, [links](/pricing), "## " for headings and "- " for list items.' },
  pricingHero: {
    eyebrow: 'Pricing',
    title: 'Simple pricing',
    lead: 'One extension, two plans. Every application form you submit with Gatecrasher counts as one application.',
    parts: [],
  },
  plans: { note: '' },
  contact: {
    eyebrow: 'Contact',
    title: 'Contact us',
    lead: "Questions, feedback or a problem with your account? Send us a message and we'll get back to you.",
    links: [{ label: 'Read the FAQ', href: '/#faq' }, { label: 'See pricing', href: '/pricing' }],
    topics: ['General question', 'Support', 'Billing', 'Privacy & data', 'Partnerships', 'Feedback'],
    name: 'Name',
    email: 'Email',
    emailPlaceholder: 'you@example.com',
    topic: 'Topic',
    subject: 'Subject',
    message: 'Message',
    send: 'Send message',
    thanks: "Thanks — your message has been received. We'll reply by email.",
  },
  legal: { title: 'Legal document', updated: '8 December 2026', onThisPage: 'On this page', body: '## 1. Section\n\nText.' },
};

let seq = 0;
export const newBlockId = () => `b${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const block = <K extends UiBlockType>(type: K, id: string, fields: Partial<UiBlockMap[K]> = {}): UiBlock =>
  ({ ...structuredClone(UI_BLOCK_DEFAULTS[type]), ...fields, id, type, hidden: false }) as unknown as UiBlock;

export const UI_DEFAULT_BLOCKS: Record<UiBlockPage, UiBlock[]> = {
  home: [
    block('hero', 'hero'),
    block('logos', 'logos'),
    block('steps', 'steps'),
    block('compare', 'compare'),
    block('cards', 'features'),
    block('pricing', 'pricing'),
    block('faq', 'faq'),
    block('cta', 'cta'),
  ],
  pricing: [block('pricingHero', 'pricingHero'), block('plans', 'plans')],
  contact: [block('contact', 'contact')],
  privacy: [block('legal', 'legal', { title: 'Privacy Policy', updated: '18 December 2026', body: PRIVACY_MD })],
  terms: [block('legal', 'legal', { title: 'Terms of Use', body: TERMS_MD })],
};

// ── Pricing plans ────────────────────────────────────────────────────────────────────────────────────────────────────

export interface UiPlan {
  id: string;
  name: string;
  tagline: string;
  price: string;
  per: string;
  note: string;
  cta: string;
  featured: boolean;
  badge: string;
  features: string[];
}

export interface UiPricing {
  plans: UiPlan[];
  /** The "Custom tokens" card: any number of tokens at a fixed price per token. */
  customEnabled: boolean;
  customName: string;
  customTagline: string;
  customPer: string;
  currency: string;
  tokenPrice: number;
  minTokens: number;
  quickAmounts: number[];
  customNote: string;
  tokensLabel: string;
  buyLabel: string;
  buyFallback: string;
  minError: string;
  customFeatures: string[];
  /** Shown after a plan button is clicked (payments are not live yet). */
  notice: string;
}

export const UI_DEFAULT_PRICING: UiPricing = {
  plans: [
    {
      id: 'free',
      name: 'Free',
      tagline: 'Try it on your job search.',
      price: '£0',
      per: 'forever',
      note: 'No card required',
      cta: 'Start for free',
      featured: false,
      badge: '',
      features: ['{limit} applications per month', 'One-click autofill', 'Saved answers and CV upload', 'AI answers for open questions', 'Resets every month'],
    },
    {
      id: 'pro',
      name: 'Pro',
      tagline: 'For an active job search.',
      price: '£1.99',
      per: '/ month',
      note: 'Cancel any time',
      cta: 'Choose Pro',
      featured: true,
      badge: 'Best value',
      features: ['Unlimited applications', 'Everything in Free'],
    },
  ],
  customEnabled: false,
  customName: 'Custom tokens',
  customTagline: 'Pay once, use whenever you need.',
  customPer: 'one-time',
  currency: '£',
  tokenPrice: 0.25,
  minTokens: 20,
  quickAmounts: [20, 50, 100, 200, 500],
  customNote: '{price} per token · minimum {min} ({minPrice})',
  tokensLabel: 'Tokens',
  buyLabel: 'Buy {n} tokens',
  buyFallback: 'Buy tokens',
  minError: 'Minimum {min} tokens, whole numbers only.',
  customFeatures: ['1 token = 1 full application', 'Tokens kept until spent', 'No subscription'],
  notice: "Payments aren't live yet — {item} will be available soon.",
};

// ── Header & footer ──────────────────────────────────────────────────────────────────────────────────────────────────

export interface UiLayout {
  logo: string;
  headerLinks: UiLink[];
  signIn: string;
  cta: UiLink;
  mobileCta: string;
  footerTagline: string;
  footerColumns: { title: string; links: UiLink[] }[];
  /** {year} = the current year. */
  copyright: string;
}

export const UI_DEFAULT_LAYOUT: UiLayout = {
  logo: 'Gatecrasher',
  headerLinks: [
    { label: 'How it works', href: '/#how' },
    { label: 'Features', href: '/#features' },
    { label: 'Pricing', href: '/pricing' },
    { label: 'FAQ', href: '/#faq' },
  ],
  signIn: 'Sign in',
  cta: { label: 'Get started free', href: '/app/extension' },
  mobileCta: 'Get started',
  footerTagline: 'Job applications, filled in one click.',
  footerColumns: [
    { title: 'Product', links: [{ label: 'How it works', href: '/#how' }, { label: 'Features', href: '/#features' }, { label: 'Pricing', href: '/pricing' }] },
    { title: 'Company', links: [{ label: 'Contact us', href: '/contact' }, { label: 'Sign in', href: '/sign-in' }] },
    { title: 'Legal', links: [{ label: 'Privacy Policy', href: '/privacy' }, { label: 'Terms of Use', href: '/terms' }] },
  ],
  copyright: '© {year} Gatecrasher',
};

// ── Whole config ─────────────────────────────────────────────────────────────────────────────────────────────────────

export type UiAllLabels = { [P in UiLabelPage]: UiLabels<P> };

/** Everything the website needs (GET /api/ui). */
export interface UiConfig {
  hidden: UiPageId[];
  blocks: Record<UiBlockPage, UiBlock[]>;
  pricing: UiPricing;
  layout: UiLayout;
  labels: UiAllLabels;
}

/** What is saved for one page. content: blocks pages { blocks, pricing? }, layout { layout }, label pages { labels }. */
export interface UiSavedPage {
  hidden?: boolean;
  content?: unknown;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function cleanBlocks(v: unknown, fallback: UiBlock[]): UiBlock[] {
  if (!Array.isArray(v)) return structuredClone(fallback);
  return v.flatMap((b): UiBlock[] => {
    if (!isObj(b) || typeof b.type !== 'string' || !(b.type in UI_BLOCK_DEFAULTS)) return [];
    const type = b.type as UiBlockType;
    return [{ ...structuredClone(UI_BLOCK_DEFAULTS[type]), ...b, id: typeof b.id === 'string' && b.id ? b.id : newBlockId(), type, hidden: b.hidden === true } as unknown as UiBlock];
  });
}

function cleanPricing(v: unknown): UiPricing {
  if (!isObj(v)) return structuredClone(UI_DEFAULT_PRICING);
  const p = { ...structuredClone(UI_DEFAULT_PRICING), ...v } as UiPricing;
  if (!Array.isArray(p.plans)) p.plans = structuredClone(UI_DEFAULT_PRICING.plans);
  p.plans = p.plans.filter(isObj).map((plan, i) => ({ ...structuredClone(UI_DEFAULT_PRICING.plans[1]!), ...plan, features: Array.isArray(plan.features) ? plan.features : [], id: plan.id || `plan${i}` }));
  p.tokenPrice = Number(p.tokenPrice) > 0 ? Number(p.tokenPrice) : UI_DEFAULT_PRICING.tokenPrice;
  p.minTokens = Number.isInteger(Number(p.minTokens)) && Number(p.minTokens) > 0 ? Number(p.minTokens) : UI_DEFAULT_PRICING.minTokens;
  p.quickAmounts = Array.isArray(p.quickAmounts) ? p.quickAmounts.map(Number).filter((n) => Number.isInteger(n) && n > 0) : UI_DEFAULT_PRICING.quickAmounts;
  return p;
}

function cleanLabels<P extends UiLabelPage>(page: P, v: unknown): UiLabels<P> {
  const out = { ...UI_LABELS[page] } as Record<string, string>;
  if (isObj(v)) for (const [k, s] of Object.entries(v)) if (k in out && typeof s === 'string') out[k] = s;
  return out as UiLabels<P>;
}

/** Builds the website config from the saved pages (missing pages / fields fall back to the defaults). */
export function resolveUi(saved: Partial<Record<string, UiSavedPage>>): UiConfig {
  const content = (id: UiPageId) => (isObj(saved[id]?.content) ? (saved[id]!.content as Record<string, unknown>) : {});
  const blocks = Object.fromEntries(UI_BLOCK_PAGES.map((id) => [id, cleanBlocks(content(id).blocks, UI_DEFAULT_BLOCKS[id])])) as UiConfig['blocks'];
  const labels = Object.fromEntries(Object.keys(UI_LABELS).map((p) => [p, cleanLabels(p as UiLabelPage, content(p as UiPageId).labels)])) as UiAllLabels;
  const layout = content('layout').layout;
  return {
    hidden: UI_PAGES.filter((p) => p.hideable && saved[p.id]?.hidden === true).map((p) => p.id),
    blocks,
    pricing: cleanPricing(content('pricing').pricing),
    layout: isObj(layout) ? ({ ...structuredClone(UI_DEFAULT_LAYOUT), ...layout } as UiLayout) : structuredClone(UI_DEFAULT_LAYOUT),
    labels,
  };
}

/** The editable content of one page, from the resolved config (what the admin editor works on). */
export function uiPageContent(config: UiConfig, id: UiPageId): Record<string, unknown> {
  if (id === 'layout') return { layout: config.layout };
  if ((UI_BLOCK_PAGES as string[]).includes(id)) {
    const b = { blocks: config.blocks[id as UiBlockPage] };
    return id === 'pricing' ? { ...b, pricing: config.pricing } : b;
  }
  return { labels: config.labels[id as UiLabelPage] };
}

/** The hidden page an API request belongs to, or null. path = the route after /api, without the query. */
export function uiBlockedBy(hidden: readonly string[], method: string, path: string): UiPageId | null {
  for (const p of UI_PAGES as readonly UiPageDef[]) {
    if (!hidden.includes(p.id)) continue;
    for (const rule of p.api) {
      const [m, r] = rule.includes(' ') ? rule.split(' ') as [string, string] : [null, rule];
      if (m && m !== method.toUpperCase()) continue;
      const exact = r.endsWith('$');
      const base = exact ? r.slice(0, -1) : r;
      if (exact ? path === base : path === base || path.startsWith(`${base}/`)) return p.id as UiPageId;
    }
  }
  return null;
}
