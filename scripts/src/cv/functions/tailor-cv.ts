import type { JsonFormat } from '../../shared/ai';
import { fillTemplate } from '../../shared/template';
import type { CandidateData, CvContent } from '../types';
import { validateCv } from './validate-cv';
import { cvContact } from './load-candidate-profile';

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


/** The prompt of "Customise the CV" with its placeholders filled in. */
export function buildCvPrompt(template: string, candidate: CandidateData, jobDescription: string, today = new Date()): string {
  return fillTemplate(template, {
    JOB_DESCRIPTION: jobDescription,
    CANDIDATE_DATA: candidate.json,
    CAREER_CHANGE_MODE: candidate.careerChangeMode ? 'ON' : 'OFF',
    TODAY: today.toISOString().slice(0, 10),
  });
}

/** LinkedIn goes on the CV exactly as written in the uploaded CV. */
export function mergeGivenData(cv: CvContent, candidate: CandidateData): CvContent {
  const linkedin = cvContact(candidate.json).linkedin;
  return linkedin ? { ...cv, personal: { ...cv.personal, linkedin } } : cv;
}
