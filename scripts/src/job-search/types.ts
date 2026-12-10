/** Links scraped from a career page (Database tab). */
export interface CrawlResult {
  links: string[];
  pages: number;
  browserPages: number;
  failedPages: number;
  /** True if the time limit stopped the crawl early. */
  timedOut: boolean;
}
