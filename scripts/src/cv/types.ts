// Contracts of the CV module: candidate profile → AI-customised CV content → A4 PDF in the 'cvs' bucket.
import type { CandidateDataSettings, CVProfile, CvFile, CvRetention } from '../shared/contracts';
export type { CandidateDataSettings, CVProfile, CvFile, CvRetention };

/** "Get candidate's data": the text of the user's uploaded CV. */
export interface CandidateData {
  /** Text of the uploaded CV ('' if none is uploaded). */
  json: string;
  /** Career change mode (no longer set in the CV tab: always off). */
  careerChangeMode: boolean;
}

/** Contact details read from the CV text ('' when not found). */
export interface CvContact {
  name: string;
  phone: string;
  email: string;
  linkedin: string;
}

/** CV written by the AI ("Customise the CV"), in the shape the PDF renderer expects. */
export interface CvContent {
  /** linkedin is not from the AI: it is copied from the candidate's data as given. */
  personal: { name: string; phone: string; email: string; location: string; nationality: string; linkedin?: string };
  title: string;
  summary: string;
  skills: { category: string; items: string[] }[];
  experience: { title: string; company: string; location: string; bullets: string[] }[];
  education: { degree: string; school: string; location: string; start: string; end: string }[];
  certifications: string[];
  languages: { language: string; level: string }[];
}

export interface SaveCvInput {
  userId: string;
  pdf: Uint8Array;
  /** Candidate name for the file name ("Fullname[-ID].pdf"). */
  name: string;
  idGeneration: boolean;
  retention: CvRetention;
  jobDescription: string;
  jobUrl: string;
  companyName?: string;
  jobTitle?: string;
}
