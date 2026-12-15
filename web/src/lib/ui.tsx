// Admin → UI on the website: page content, labels and hidden pages from GET /api/ui. Pages wait for it (defaults if it
// fails), so users never see the default text flash before the admin's text.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import {
  UI_PAGES,
  fillLabel,
  resolveUi,
  type UiBlockPage,
  type UiConfig,
  type UiLabelPage,
  type UiLabels,
  type UiPageId,
} from '@gatecrasher/scripts/contracts';

/** The defaults, with {limit} (normally filled in by the server) set to the default Free limit. */
const defaults = (): UiConfig => JSON.parse(JSON.stringify(resolveUi({})).replaceAll('{limit}', '25')) as UiConfig;

const UiContext = createContext<UiConfig>(defaults());

export function UiProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<UiConfig | null>(null);
  useEffect(() => {
    fetch('/api/ui')
      .then((r) => (r.ok ? (r.json() as Promise<UiConfig>) : Promise.reject(new Error(r.statusText))))
      .then(setConfig, () => setConfig(defaults()));
  }, []);
  if (!config) return null;
  return <UiContext.Provider value={config}>{children}</UiContext.Provider>;
}

export const useUi = () => useContext(UiContext);
export const useLabels = <P extends UiLabelPage>(page: P): UiLabels<P> => useContext(UiContext).labels[page];
export const useBlocks = (page: UiBlockPage) => useContext(UiContext).blocks[page];
export const usePricing = () => useContext(UiContext).pricing;
export const useLayout = () => useContext(UiContext).layout;
export const fill = fillLabel;

export function useIsHidden() {
  const { hidden } = useUi();
  return (id: UiPageId) => hidden.includes(id);
}

/** False when a link points at a hidden page. */
export function useHrefVisible() {
  const { hidden } = useUi();
  return (href: string) => {
    const path = href.replace(/^https?:\/\/[^/]+/, '').split(/[?#]/)[0] ?? '';
    if (!path.startsWith('/') || path === '/') return true;
    const page = UI_PAGES.find((p) => p.path === path.replace(/\/$/, ''));
    return !page || !hidden.includes(page.id);
  };
}

const APP_ORDER: UiPageId[] = ['dashboard', 'extension', 'logs', 'browser', 'cv', 'database', 'account', 'settings'];

/** Where a hidden page sends the user. */
function fallbackOf(id: UiPageId, hidden: readonly string[]): string {
  const page = UI_PAGES.find((p) => p.id === id);
  if (id === 'resetPassword') return '/sign-in';
  if (page?.group === 'Website') return '/';
  if (page?.group === 'Settings' && !hidden.includes('settings')) return '/app/settings';
  if (id === 'changePassword' && !hidden.includes('account')) return '/app/account';
  const first = APP_ORDER.find((p) => !hidden.includes(p));
  return first ? UI_PAGES.find((p) => p.id === first)!.path : '/';
}

/** Renders the page, or sends the user away when the admin has hidden it. */
export function PageGuard({ id, children }: { id: UiPageId; children: ReactNode }) {
  const { hidden } = useUi();
  if (hidden.includes(id)) return <Navigate to={fallbackOf(id, hidden)} replace />;
  return <>{children}</>;
}

/** Sends /app to the first visible app page. */
export function AppIndex() {
  const { hidden } = useUi();
  const first = APP_ORDER.find((p) => !hidden.includes(p));
  return <Navigate to={first ? UI_PAGES.find((p) => p.id === first)!.path : '/'} replace />;
}
