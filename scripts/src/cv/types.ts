import type { CandidateProfile, CvDocument, JobPosting } from '../shared/types';
export type { CandidateProfile, CvDocument, JobPosting };

export interface JobRequirements {
  skills: string[];
  keywords: string[];
  seniority?: string;
  responsibilities: string[];
}

export interface CvTemplate {
  id: string;
  name: string;
}
