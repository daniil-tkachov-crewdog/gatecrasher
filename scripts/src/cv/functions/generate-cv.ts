// CV Generation stage, for one job advert (workflow). Every step is logged:
// 1 "Get candidate's data" — CV tab fields ticked in Admin → Workflow → CV generation.
// 2 "Get the job description text" — opens the advert in the run's browser tab and reads its text.
// 3 "Customise the CV" — the admin AI prompt (with its model) writes the CV as JSON (forced shape).
// 4 "Generate PDF customised CV" — renders an A4 PDF in the CV style chosen on the CV creation screen, saves it to the 'cvs' bucket and Account → Storage.
// Ported from Job Spammer steps/cvGeneration.ts.
import type { JobAdvert, StepLog, WorkflowContext } from '../../pipeline/types';
import { readJobDescription } from '../../job-search/functions/browser-page';
import { isPageTimeout, PAGE_READ_MS, recoverPage, withTimeout } from '../../shared/page-timeouts';
import { askUserForHelp } from '../../pipeline/ask-for-help';
import { aiLabel, errText, stepAi } from '../../job-search/functions/page-utils';
import type { CvFile } from '../types';
import { loadCandidateProfile } from './load-candidate-profile';
import { renderCvPdf } from './render-cv-pdf';
import { saveCv } from './save-cv';
import { buildCvPrompt, CV_FORMAT, mergeGivenData } from './tailor-cv';
import { validateCv } from './validate-cv';

/** Job descriptions shorter than this are treated as "page not read". */
const MIN_DESCRIPTION_CHARS = 200;
const MAX_DESCRIPTION_CHARS = 15_000;

/** Returns the saved CV, or null if it failed / was stopped. Never throws. */
export async function generateCv(ctx: WorkflowContext, job: JobAdvert, opts: { isLast?: boolean } = {}): Promise<CvFile | null> {
  const who = ` — ${job.company}${job.title ? `: ${job.title}` : ''}`;
  const stage = await ctx.log.task('cv', `CV generation${who}`, job.url);
  const fail = async (step: StepLog, title: string, err: unknown): Promise<null> => {
    await step.end('failed');
    await ctx.log.add('error', `${title}${who}`, errText(err));
    await stage.end('failed');
    return null;
  };

  try {
    // 1. Get candidate's data.
    if (!(await ctx.checkpoint())) return null;
    const step1 = await ctx.log.task('cv', `Step: Get candidate's data${who}`);
    const candidate = loadCandidateProfile(ctx.settings.cvProfile, ctx.settings.cv.candidateFields, true);
    if (candidate.json === '{}') return fail(step1, "No candidate's data", 'Fill in the CV tab');
    await step1.end('done', { details: `Career change mode: ${candidate.careerChangeMode ? 'ON' : 'OFF'}\n\n${candidate.json}` });

    // 2. Get the job description text.
    if (!(await ctx.checkpoint())) return null;
    const step2 = await ctx.log.task('cv', `Step: Get the job description text${who}`, job.url);
    // Read the page; the same error twice → ask the user for help in the Browser tab (they fix the page or skip).
    let description = '';
    let lastError: unknown = null;
    for (let attempt = 1; !description; attempt++) {
      try {
        const text = (await readJobDescription(await ctx.page(), job.url, ctx.signal)).slice(0, MAX_DESCRIPTION_CHARS);
        if (ctx.signal.aborted) return null;
        if (text.length < MIN_DESCRIPTION_CHARS) throw new Error(`Only ${text.length} characters of text on the page`);
        description = text;
      } catch (err) {
        if (ctx.signal.aborted) return null;
        lastError = err;
        if (isPageTimeout(err)) await recoverPage(await ctx.page());
        if (attempt < 2) continue;
        const page = await ctx.page();
        const answer = await askUserForHelp(ctx, {
          problem: `the job advert page could not be read (${errText(err)})`,
          who,
          isLast: !!opts.isLast,
          isDone: async () => !page.url().startsWith(job.url),
        });
        if (answer !== 'done') {
          if (answer === 'stopped') return null;
          return fail(step2, 'Could not read the job description', lastError);
        }
        try {
          const text = ((await withTimeout(page.evaluate('document.body ? document.body.innerText : ""'), PAGE_READ_MS, 'Read the page')) as string).slice(0, MAX_DESCRIPTION_CHARS);
          if (text.length < MIN_DESCRIPTION_CHARS) throw new Error(`Only ${text.length} characters of text on the page`);
          description = text;
        } catch (e) {
          return fail(step2, 'Could not read the job description', e);
        }
      }
    }
    await step2.end('done', { details: `${description.length} characters\n\n${description}` });

    // 3. Customise the CV.
    if (!(await ctx.checkpoint())) return null;
    const prompt = buildCvPrompt(ctx.settings.cv.customise.prompt, candidate, description);
    const step3 = await ctx.log.task('ai', `AI task: Customise the CV${who}`, prompt);
    let cv;
    try {
      const res = await ctx.ai(prompt, { format: CV_FORMAT, ...stepAi(ctx.settings.cv.customise) });
      await ctx.log.add('ai', `AI output (${aiLabel(res)}): CV${who}`, res.output);
      cv = mergeGivenData(validateCv(res.output), candidate);
    } catch (err) {
      if (ctx.signal.aborted) return null;
      return fail(step3, 'AI task failed: Customise the CV', err);
    }
    await step3.end('done');

    // 4. Generate the PDF and save it.
    if (!(await ctx.checkpoint())) return null;
    const step4 = await ctx.log.task('cv', `Step: Generate PDF customised CV${who}`);
    try {
      const saved = await saveCv(ctx.db, {
        userId: ctx.userId,
        pdf: await renderCvPdf(cv, ctx.settings.cvProfile?.cvStyle),
        name: ctx.settings.cvProfile?.name?.trim() || cv.personal.name,
        idGeneration: ctx.settings.cv.idGeneration,
        retention: ctx.settings.cvRetention,
        jobDescription: description,
        jobUrl: job.url,
        companyName: job.company,
        ...(job.title ? { jobTitle: job.title } : {}),
      });
      await step4.end('done', { details: saved.fileName });
      await stage.end('done', { details: `${job.url}\nCV: ${saved.fileName}` });
      await ctx.log.add('cv', `CV ready: ${saved.fileName}${who}`, 'Account → Storage → CVs');
      return saved;
    } catch (err) {
      if (ctx.signal.aborted) return null;
      return fail(step4, 'Could not generate the PDF CV', err);
    }
  } catch (err) {
    if (ctx.signal.aborted) return null;
    await ctx.log.add('error', `CV generation error${who}`, errText(err));
    await stage.end('failed');
    return null;
  }
}
