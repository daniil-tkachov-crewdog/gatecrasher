/** Domain types shared across all pipeline steps. */
export type Id = string;

export interface Company {
  id: Id;
  name: string;
  /** Company's own website domain — the only source used for job search. */
  domain: string;
}

export interface JobPosting {
  id: Id;
  companyId: Id;
  title: string;
  url: string;
  location?: string;
  description: string;
  discoveredAt: string;
}

export interface CandidateProfile {
  id: Id;
  fullName: string;
  email: string;
  summary: string;
  experience: unknown[];
  education: unknown[];
  skills: string[];
}

export interface CvDocument {
  id: Id;
  candidateId: Id;
  jobId?: Id;
  content: unknown;
  pdfPath?: string;
}

export type ApplicationStatus = 'pending' | 'submitted' | 'failed' | 'needs_action';

export interface Application {
  id: Id;
  jobId: Id;
  cvId: Id;
  status: ApplicationStatus;
  submittedAt?: string;
  error?: string;
}
