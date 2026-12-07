import type { Company, JobPosting } from '../shared/types';
export type { Company, JobPosting };

export interface SearchCriteria {
  titles: string[];
  locations: string[];
  keywords: string[];
  excludeKeywords: string[];
}

export interface CareersPage {
  companyId: string;
  url: string;
  /** How postings are rendered on the company's own site. */
  kind: 'static' | 'dynamic' | 'embedded';
}

/** Links scraped from a career page (Database tab). */
export interface CrawlResult {
  links: string[];
  pages: number;
  browserPages: number;
  failedPages: number;
  /** True if the time limit stopped the crawl early. */
  timedOut: boolean;
}

export interface RawPage {
  url: string;
  html: string;
  fetchedAt: string;
}
