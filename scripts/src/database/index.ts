// Public API of the Database module. Import only from here. The scraper is crawlCareersPage in job-search.
export { pageKey, entryKey, splitDuplicates, duplicateIds } from './functions/entry-key';
export { normalizeInput, validUrl, withScheme } from './functions/normalize-input';
export type * from './types';
