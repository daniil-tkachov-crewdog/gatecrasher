// What the script fills: the Extension tab answers, then the Personal Information answers, then the contact details read
// from the CV text for anything left empty.
import type { ExtensionAnswers, PersonalInfo, ProfileKey } from '../../shared/contracts';
import { cvContact } from '../../cv/functions/load-candidate-profile';
import type { Profile } from '../types';

export function buildProfile(answers: ExtensionAnswers, personal: PersonalInfo, cvText: string): Profile {
  const cv = cvContact(cvText);
  const { custom, ...rest } = answers;
  const values: Partial<Record<ProfileKey, string>> = {};
  for (const [k, v] of Object.entries({ ...personal, ...rest }) as [ProfileKey, string][]) if (v.trim()) values[k] = v.trim();

  const [cvFirst = '', ...cvRest] = cv.name.split(' ');
  const fallback = (k: ProfileKey, v: string) => {
    if (!values[k] && v) values[k] = v;
  };
  fallback('firstName', cvFirst);
  fallback('lastName', cvRest.join(' '));
  fallback('email', cv.email);
  fallback('phone', cv.phone);
  fallback('linkedin', cv.linkedin);
  const full = [values.firstName, values.lastName].filter(Boolean).join(' ') || cv.name;
  if (full) values.fullName = full;
  const location = [values.city, values.country].filter(Boolean).join(', ');
  if (location) values.location = location;
  return { values, custom };
}
