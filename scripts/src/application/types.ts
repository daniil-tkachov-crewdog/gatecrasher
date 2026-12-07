import type { Application, CvDocument, JobPosting } from '../shared/types';
export type { Application, CvDocument, JobPosting };

export type ApplicationMethod =
  | { kind: 'form'; url: string }
  | { kind: 'email'; to: string }
  | { kind: 'account_required'; url: string };

export interface ApplicationPayload {
  job: JobPosting;
  cv: CvDocument;
  coverLetter?: string;
  answers: Record<string, string>;
}

export interface SubmissionReceipt {
  submittedAt: string;
  confirmation?: string;
}
