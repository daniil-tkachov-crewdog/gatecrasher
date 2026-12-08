// "I'm stuck, need help": the last resort of any workflow step that works on a page, after the error came back twice
// and the AI has read the whole page. Logs "Action required", shows the banner in the Browser tab and waits:
// - the user fixes the page (or clicks "Done") → 'done', the step carries on;
// - the user clicks "Skip this application", or nobody answers in 1 minute → 'skip', the run moves to the next job;
// - it was the last job: waits 5 minutes, then stops the workflow (nobody is watching) → 'stopped'.
import type { UserHelp, WorkflowContext } from './types';

export const HELP_WAIT_MS = 60_000;
export const LAST_JOB_WAIT_MS = 5 * 60_000;

export interface HelpRequest {
  /** What blocks the step, one sentence. */
  problem: string;
  /** " — Company: Job title" suffix for the logs. */
  who: string;
  /** No job comes after this one. */
  isLast: boolean;
  /** True once the page changed (the user did something). Checked every 2 s. */
  isDone: () => Promise<boolean>;
}

export async function askUserForHelp(ctx: WorkflowContext, req: HelpRequest): Promise<Exclude<UserHelp, 'timeout'>> {
  const waitMs = req.isLast ? LAST_JOB_WAIT_MS : HELP_WAIT_MS;
  const minutes = Math.round(waitMs / 60_000);
  const message = `I'm stuck, need some help${req.who}: ${req.problem}`;
  await ctx.log.add(
    'action-required',
    message,
    `Open the Browser tab to see where I'm stuck: fix it there (or click "Done, continue"), or click "Skip this application".\n` +
      (req.isLast
        ? `This is the last application: if nobody answers in ${minutes} minutes, the workflow stops.`
        : `If nobody answers in ${minutes} minute, this application is skipped and the next one starts.`),
  );
  const answer = await ctx.waitForUser(message, req.isDone, { timeoutMs: waitMs, skippable: true });
  if (answer === 'stopped') return 'stopped';
  if (answer === 'done') return 'done';
  if (answer === 'skip') {
    await ctx.log.add('apply', `Application skipped by you${req.who}`);
    return 'skip';
  }
  if (!req.isLast) {
    await ctx.log.add('apply', `No answer in ${minutes} minute — application skipped${req.who}`);
    return 'skip';
  }
  await ctx.log.add('system', `No answer in ${minutes} minutes and no more applications — stopping the workflow`);
  await ctx.stopWorkflow(`Nobody answered the "I'm stuck" request for ${minutes} minutes`);
  return 'stopped';
}
