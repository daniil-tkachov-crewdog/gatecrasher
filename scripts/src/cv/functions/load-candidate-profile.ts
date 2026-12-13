import type { CandidateData, CvContact, CVProfile } from '../types';

/** "Get candidate's data": the text of the user's uploaded CV (CV tab). */
export function loadCandidateProfile(profile: CVProfile | null): CandidateData {
  return { json: profile?.cvText.trim() ?? '', careerChangeMode: false };
}

/** Name, phone, email and LinkedIn read from the CV text; '' for each one not found. */
export function cvContact(text: string): CvContact {
  const email = /[\w.+-]+@[\w-]+(\.[\w-]+)+/.exec(text)?.[0] ?? '';
  const linkedin = /(https?:\/\/)?([\w-]+\.)?linkedin\.com\/in\/[\w%-]+\/?/i.exec(text)?.[0] ?? '';
  const phone = /(\+|00)?\d[\d ()-]{7,}\d/.exec(text)?.[0].trim() ?? '';
  // The name: the first short line of letters only (2-4 words), usually the CV's first line.
  const name = text.split('\n').map((l) => l.trim()).find((l) => /^[\p{L}'.-]+( [\p{L}'.-]+){1,3}$/u.test(l)) ?? '';
  return { name, phone, email, linkedin };
}
