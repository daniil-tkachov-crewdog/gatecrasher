// Step 1 "Get the entry data": takes the Dashboard data, keeps only the fields ticked in the step settings, and turns
// it into {X} placeholder values for prompts (unused/empty fields become "any") and raw lists for scripted checks.
// Ported from Job Spammer steps/entryData.ts.
import { JOB_TYPE_OPTIONS, SENIORITY_OPTIONS, type EntryDataSettings, type SearchCriteria } from '../../shared/contracts';

export type EntryValues = Record<string, string>;
/** Ticked, non-empty field values. Empty list = field not used. */
export type EntryLists = Record<'JOB_TITLE' | 'LOCATION' | 'JOB_TYPE' | 'SENIORITY' | 'SECTOR', string[]>;

const ANY = 'any';

const labelList = <T extends string>(values: T[], options: { value: T; label: string }[]): string[] => values.map((v) => options.find((o) => o.value === v)?.label ?? v);

export function getEntryData(c: SearchCriteria, use: EntryDataSettings): { values: EntryValues; lists: EntryLists } {
  const pick = (on: boolean, v: string): string => (on && v.trim() ? v.trim() : ANY);
  const values: EntryValues = {
    JOB_TITLE: pick(use.jobTitle, c.jobTitle),
    LOCATION: pick(use.location, c.location),
    COMPANIES: pick(use.companies, c.companies.join(', ')),
    JOB_TYPE: pick(use.jobTypes, labelList(c.jobTypes, JOB_TYPE_OPTIONS).join(' or ')),
    SENIORITY: pick(use.seniority, labelList(c.seniority, SENIORITY_OPTIONS).join(' or ')),
    SECTOR: pick(use.sector, c.sector ?? ''),
    COMPANY_COUNT: String(c.companyCount),
  };
  const one = (on: boolean, v: string): string[] => (on && v.trim() ? [v.trim()] : []);
  const lists: EntryLists = {
    JOB_TITLE: one(use.jobTitle, c.jobTitle),
    LOCATION: one(use.location, c.location),
    JOB_TYPE: use.jobTypes ? labelList(c.jobTypes, JOB_TYPE_OPTIONS) : [],
    SENIORITY: use.seniority ? labelList(c.seniority, SENIORITY_OPTIONS) : [],
    SECTOR: one(use.sector, c.sector ?? ''),
  };
  return { values, lists };
}

/** True when the Dashboard "Company name" field has companies (and the field is used). */
export const hasGivenCompanies = (values: EntryValues): boolean => !!values.COMPANIES && values.COMPANIES !== ANY;
