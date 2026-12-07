import { askAi, type AiCredentials, type JsonFormat } from '../../shared/ai';
import { fillTemplate } from '../../shared/template';
import type { CandidateData, CvContent } from '../types';
import { validateCv } from './validate-cv';

const str = { type: 'string' };
const strList = { type: 'array', items: str };
const obj = (props: Record<string, unknown>) => ({ type: 'object', additionalProperties: false, required: Object.keys(props), properties: props });

/** Forces the "Customise the CV" answer into the shape the PDF renderer expects. */
export const CV_FORMAT: JsonFormat = {
  name: 'cv',
  schema: obj({
    personal: obj({ name: str, phone: str, email: str, location: str, nationality: str }),
    title: str,
    summary: str,
    skills: { type: 'array', items: obj({ category: str, items: strList }) },
    experience: { type: 'array', items: obj({ title: str, company: str, location: str, bullets: strList }) },
    education: { type: 'array', items: obj({ degree: str, school: str, location: str, start: str, end: str }) },
    certifications: strList,
    languages: { type: 'array', items: obj({ language: str, level: str }) },
  }),
};

export interface TailorCvResult {
  cv: CvContent;
  prompt: string;
  model: string;
  webSearch: boolean;
  /** Raw AI answer, for the logs. */
  output: string;
}

/** The prompt of "Customise the CV" with its placeholders filled in. */
export function buildCvPrompt(template: string, candidate: CandidateData, jobDescription: string, today = new Date()): string {
  return fillTemplate(template, {
    JOB_DESCRIPTION: jobDescription,
    CANDIDATE_DATA: candidate.json,
    CAREER_CHANGE_MODE: candidate.careerChangeMode ? 'ON' : 'OFF',
    TODAY: today.toISOString().slice(0, 10),
  });
}

/** LinkedIn goes on the CV exactly as given; skills typed in the CV tab always go on the CV (added to the first category). */
export function mergeGivenData(cv: CvContent, candidate: CandidateData): CvContent {
  const given = JSON.parse(candidate.json) as { linkedin?: unknown; skills?: unknown };
  const out: CvContent = { ...cv, personal: { ...cv.personal }, skills: cv.skills.map((s) => ({ ...s, items: [...s.items] })) };
  if (typeof given.linkedin === 'string' && given.linkedin.trim()) out.personal.linkedin = given.linkedin.trim();
  const onCv = new Set(out.skills.flatMap((s) => s.items.map((i) => i.toLowerCase())));
  const missing = (Array.isArray(given.skills) ? given.skills : []).filter((s): s is string => typeof s === 'string' && !!s.trim() && !onCv.has(s.trim().toLowerCase()));
  if (missing.length) {
    if (out.skills[0]) out.skills[0].items.unshift(...missing);
    else out.skills.push({ category: 'Skills', items: missing });
  }
  return out;
}

/** "Customise the CV": asks the AI to write the CV for one job description. Throws a readable Error on failure. */
export async function tailorCv(
  creds: AiCredentials,
  promptTemplate: string,
  candidate: CandidateData,
  jobDescription: string,
  signal?: AbortSignal,
): Promise<TailorCvResult> {
  const prompt = buildCvPrompt(promptTemplate, candidate, jobDescription);
  const res = await askAi(creds, prompt, { format: CV_FORMAT, ...(signal ? { signal } : {}) });
  return { cv: mergeGivenData(validateCv(res.output), candidate), prompt, model: res.model, webSearch: res.webSearch, output: res.output };
}
