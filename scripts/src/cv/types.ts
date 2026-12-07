// Contracts of the CV module: candidate profile → AI-customised CV content → A4 PDF in the 'cvs' bucket.
import type { CandidateDataSettings, CVExperience, CVProfile, CvFile, CvRetention } from '../shared/contracts';
export type { CandidateDataSettings, CVExperience, CVProfile, CvFile, CvRetention };

/** "Get candidate's data": the CV tab fields ticked in the step settings. */
export interface CandidateData {
  /** Ticked, non-empty CV fields as pretty JSON ('{}' if there is no CV profile). */
  json: string;
  /** Career change mode: on in the CV tab and ticked in the step settings. */
  careerChangeMode: boolean;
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
