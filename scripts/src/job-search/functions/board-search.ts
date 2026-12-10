// Web search branch when "Where to look" = Job boards (2.1.1): instead of AI + company websites, searches every job
// board enabled in Admin → Workflow → Web search settings. For each board:
// 1. Fills its search URL with the entry data ({JOB_TITLE}, {LOCATION}…; URL-encoded, unused fields left empty).
// 2. Opens the results in the Browser tab and collects links from up to the board's "max pages" ("Next" / "Load more").
//    When the board shows a log-in wall (or "Needs log-in" is ticked and nothing is found), the user is asked to log in
//    in the Browser tab (skippable), then the results are read again.
// 3. Keeps the links on the board that look like a job advert and whose link text has the job title of the run.
// The adverts then go through Job verification (2.1.2) like any other job page. No AI.
import type { JobAdvert, WorkflowContext } from '../../pipeline/types';
import type { JobBoard } from '../../shared/contracts';
import { fillTemplate } from '../../shared/template';
import { collectLinks, type PageLink } from './browser-page';
import type { EntryLists, EntryValues } from './entry-data';
import { FILE_RE, JUNK_URL_RE, errText, titleMatcher } from './page-utils';

const BOARD_FIELDS = ['JOB_TITLE', 'LOCATION', 'JOB_TYPE', 'SENIORITY', 'SECTOR'] as const;
/** Link paths that point to a single job advert on common boards. */
const ADVERT_PATH_RE = /(job|jobs|vacanc|position|opening|career|viewjob|rc\/clk|pagead|\/[a-z-]+-\d{5,}|\d{6,})/i;
/** Log-in wall URLs. */
const LOGIN_RE = /(login|log-in|signin|sign-in|authwall|checkpoint|\/auth\b|account\/login)/i;
const LOGIN_WAIT_MS = 10 * 60_000;

/** The board's search URL for this run: entry data URL-encoded; "any" (unused / empty) becomes empty. */
export function boardSearchUrl(template: string, values: EntryValues): string {
  const enc: Record<string, string> = {};
  for (const k of BOARD_FIELDS) {
    const v = (values[k] ?? '').trim();
    enc[k] = !v || v === 'any' ? '' : encodeURIComponent(v);
  }
  return fillTemplate(template, enc);
}

const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
};

/** True when `host` is the board's site or one of its subdomains (uk.indeed.com for indeed.com). */
const onSite = (host: string, site: string): boolean => !!site && (host === site || host.endsWith(`.${site}`));

/**
 * Job advert links among a board results page's links: on the board's own site, an advert-looking path (not the
 * search page itself, not a file / legal page) and — when the run has a job title — the title in the link text.
 */
export function pickBoardAdverts(links: PageLink[], searchUrl: string, lists: EntryLists): PageLink[] {
  const site = hostOf(searchUrl);
  let searchPath = '';
  try {
    searchPath = new URL(searchUrl).pathname.replace(/\/+$/, '');
  } catch {
    /* keep '' */
  }
  const title = lists.JOB_TITLE[0];
  const at = title ? titleMatcher(title) : null;
  const seen = new Set<string>();
  const out: PageLink[] = [];
  for (const l of links) {
    let u: URL;
    try {
      u = new URL(l.url);
    } catch {
      continue;
    }
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (!onSite(host, site)) continue;
    const path = u.pathname.replace(/\/+$/, '');
    if (path === searchPath || FILE_RE.test(path) || JUNK_URL_RE.test(path) || LOGIN_RE.test(path)) continue;
    if (!ADVERT_PATH_RE.test(`${path}${u.search}`)) continue;
    if (at && at(l.text) < 0) continue;
    const key = `${host}${path}${u.search}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(l);
  }
  return out;
}

async function readBoard(ctx: WorkflowContext, board: JobBoard, url: string, lists: EntryLists): Promise<{ adverts: PageLink[]; pages: number; wall: boolean }> {
  const page = await ctx.page();
  const { links, pages } = await collectLinks(page, url, ctx.signal, { allHosts: true, maxPages: board.maxPages });
  const wall = LOGIN_RE.test(page.url());
  return { adverts: pickBoardAdverts(links, url, lists), pages, wall };
}

/** Job adverts from every enabled board, de-duplicated. Null if the run was stopped. */
export async function searchJobBoards(ctx: WorkflowContext, values: EntryValues, lists: EntryLists): Promise<{ jobs: JobAdvert[]; boards: { board: JobBoard; found: number }[] } | null> {
  const boards = ctx.settings.webSearch.boards.filter((b) => b.enabled);
  const jobs: JobAdvert[] = [];
  const perBoard: { board: JobBoard; found: number }[] = [];
  const seen = new Set<string>();
  if (!boards.length) {
    await ctx.log.add('error', 'No job boards are turned on', 'Admin → Workflow → Web search → Job boards');
    return { jobs, boards: perBoard };
  }
  for (const board of boards) {
    if (!(await ctx.checkpoint())) return null;
    const url = boardSearchUrl(board.searchUrl, values);
    const task = await ctx.log.task('search', `Searching ${board.name}`, url);
    try {
      let r = await readBoard(ctx, board, url, lists);
      if (ctx.signal.aborted) return null;
      if (r.wall || (board.needsLogin && !r.adverts.length)) {
        const page = await ctx.page();
        const answer = await ctx.waitForUser(
          `${board.name} needs you to log in. Log in in the Browser tab, then click "Done, continue" (or skip this board).`,
          async () => !LOGIN_RE.test(page.url()) && onSite(hostOf(page.url()), hostOf(url)),
          { timeoutMs: LOGIN_WAIT_MS, skippable: true },
        );
        if (answer === 'stopped') return null;
        if (answer === 'done') r = await readBoard(ctx, board, url, lists);
        else await ctx.log.add('system', `${board.name} skipped: not logged in`);
      }
      if (ctx.signal.aborted) return null;
      let found = 0;
      for (const a of r.adverts) {
        const key = a.url.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        found++;
        jobs.push({ url: a.url, company: board.name, title: a.text, location: lists.LOCATION[0] ?? '', board: { name: board.name, applyOnBoard: board.applyOnBoard } });
      }
      perBoard.push({ board, found });
      await task.end('done', { details: `${found} job adverts from ${r.pages} result pages\n${url}\n\n${r.adverts.map((a) => `${a.text} — ${a.url}`).join('\n') || 'None'}` });
    } catch (err) {
      if (ctx.signal.aborted) return null;
      perBoard.push({ board, found: 0 });
      await task.end('failed', { details: `${url}\n${errText(err)}` });
      await ctx.log.add('error', `Could not search ${board.name}`, `${url}\n${errText(err)}`);
    }
  }
  return { jobs, boards: perBoard };
}
