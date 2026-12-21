import { describe, expect, it } from 'vitest';
import { DEFAULT_EXTENSION_SENSITIVE_WORDS, DEFAULT_EXTENSION_SYNONYMS } from '../../shared/contracts';
import { buildProfile, cleanLabel, detectScore, matchKey, pickOption, planFill, cleanAiAnswers, type FormFieldInfo } from '../index';
import { DEFAULTS } from '../../settings/defaults';

const settings = { synonyms: DEFAULT_EXTENSION_SYNONYMS, sensitiveWords: DEFAULT_EXTENSION_SENSITIVE_WORDS };
const field = (p: Partial<FormFieldInfo>): FormFieldInfo => ({ id: 'e1', kind: 'text', label: '', hint: '', placeholder: '', autocomplete: '', options: [], required: false, value: '', ...p });
const m = (p: Partial<FormFieldInfo>) => matchKey(field(p), DEFAULT_EXTENSION_SYNONYMS);

describe('matchKey', () => {
  it('uses the autocomplete attribute first', () => {
    expect(m({ autocomplete: 'given-name', label: 'Something' })).toBe('firstName');
    expect(m({ autocomplete: 'section-x postal-code' })).toBe('postcode');
  });
  it('matches labels, the longest phrase winning', () => {
    expect(m({ label: 'First Name *' })).toBe('firstName');
    expect(m({ label: 'Company name' })).toBe('currentCompany');
    expect(m({ label: 'Name' })).toBe('fullName');
    expect(m({ label: 'LinkedIn Profile URL' })).toBe('linkedin');
  });
  it('falls back to name / id attributes', () => {
    expect(m({ hint: 'candidate_lastName' })).toBe('lastName');
  });
  it('does not match single words inside long questions', () => {
    expect(m({ label: 'What is the name of the person who referred you to this job?' })).toBeNull();
    expect(m({ label: 'Is this going to be your first job ever?' })).toBeNull();
    expect(m({ label: 'I have read the privacy notice' })).toBe('privacyConsent');
  });
  it('matches the screening questions', () => {
    expect(m({ label: 'Do you have any unspent criminal convictions?' })).toBe('criminalConvictions');
    expect(m({ label: 'County' })).toBe('county');
    expect(m({ label: 'Did a current employee recommend you for this job?' })).toBe('employeeReferral');
    expect(m({ label: 'Are you available to work full time 40 hours per week?' })).toBe('fullTime');
    expect(m({ label: 'Are you able to work weekends?' })).toBe('weekends');
  });
  it('matches multi-word phrases in questions', () => {
    expect(m({ label: 'Are you legally authorized to work in the United States?' })).toBe('workAuthorisation');
  });
});

describe('pickOption', () => {
  it('maps yes / no and countries', () => {
    expect(pickOption(['Select...', 'Yes', 'No'], 'yes')).toBe('Yes');
    expect(pickOption(['No, I am not', 'Yes, I am'], 'Y')).toBe('Yes, I am');
    expect(pickOption(['France', 'United Kingdom'], 'UK')).toBe('United Kingdom');
  });
  it('returns null when nothing fits', () => {
    expect(pickOption(['Red', 'Blue'], 'Green')).toBeNull();
    expect(pickOption(['1 year', '2 to 5 years'], '')).toBeNull();
  });
});

describe('buildProfile', () => {
  it('fills gaps from the CV text', () => {
    const p = buildProfile({ ...DEFAULTS.extension_answers, city: 'London', country: 'United Kingdom' }, DEFAULTS.personal_info, 'Jane Doe\njane@example.com\n+44 7700 900123');
    expect(p.values).toMatchObject({ firstName: 'Jane', lastName: 'Doe', fullName: 'Jane Doe', email: 'jane@example.com', location: 'London, United Kingdom' });
  });
});

describe('planFill', () => {
  const profile = buildProfile({ ...DEFAULTS.extension_answers, firstName: 'Jane', phone: '07700 900123', sponsorship: 'No', custom: [{ question: 'How did you hear about us?', answer: 'LinkedIn' }] }, DEFAULTS.personal_info, '');
  const plan = (f: Partial<FormFieldInfo>) => planFill([field(f)], profile, settings)[0];

  it('fills saved answers by script', () => {
    expect(plan({ label: 'First name' })).toMatchObject({ by: 'script', value: 'Jane' });
    expect(plan({ kind: 'radio', label: 'Will you require visa sponsorship?', options: ['Yes', 'No'] })).toMatchObject({ by: 'script', value: 'No' });
    expect(plan({ kind: 'select', label: 'How did you hear about us?', options: ['Indeed', 'LinkedIn'] })).toMatchObject({ by: 'script', value: 'LinkedIn' });
  });
  it('sends the CV to CV / resume uploads', () => {
    expect(plan({ kind: 'file', label: 'Resume/CV' })).toMatchObject({ by: 'cv' });
    expect(plan({ kind: 'file', label: 'Cover letter' })).toMatchObject({ by: 'user' });
  });
  it('leaves sensitive questions without an answer to the user', () => {
    expect(plan({ kind: 'select', label: 'Gender', options: ['Male', 'Female'] })).toMatchObject({ by: 'user' });
    expect(plan({ label: 'Expected salary' })).toMatchObject({ by: 'user' });
    expect(plan({ kind: 'checkbox', label: 'I agree to the terms' })).toMatchObject({ by: 'user' });
  });
  it('sends open questions to the AI and skips filled fields', () => {
    expect(plan({ kind: 'textarea', label: 'Why do you want to work here?' })).toMatchObject({ by: 'ai' });
    expect(plan({ label: 'First name', value: 'Already' })).toMatchObject({ by: 'skip' });
  });
});

describe('planFill: uploads and follow-ups', () => {
  const profile = buildProfile({ ...DEFAULTS.extension_answers, criminalConvictions: 'No', hearAboutUs: 'LinkedIn' }, DEFAULTS.personal_info, '');
  it('puts the CV into an "Attach" input but not a cover letter one', () => {
    const r = planFill([field({ id: 'a', kind: 'file', label: 'Cover letter' }), field({ id: 'b', kind: 'file', label: 'Attach' })], profile, settings);
    expect(r.map((d) => d.by)).toEqual(['user', 'cv']);
  });
  it('answers N/A to "If yes, please provide details" after a No', () => {
    const r = planFill([field({ id: 'a', kind: 'radio', label: 'Do you have any unspent convictions?*', options: ['Yes', 'No'] }), field({ id: 'b', kind: 'textarea', label: 'If yes, please provide details' })], profile, settings);
    expect(r).toMatchObject([{ by: 'script', value: 'No' }, { by: 'script', value: 'N/A' }]);
  });
  it('picks a saved answer in a dropdown', () => {
    expect(planFill([field({ kind: 'combobox', label: 'How did you hear about this job?*', options: ['Indeed', 'LinkedIn'] })], profile, settings)[0]).toMatchObject({ by: 'script', value: 'LinkedIn' });
  });
});

describe('planFill: labels, phone, consent boxes', () => {
  const profile = buildProfile({ ...DEFAULTS.extension_answers, firstName: 'Jane', phone: '07700 900123', phoneCountryCode: '+44', privacyConsent: 'Yes', contactConsent: 'No', residency3Years: 'Yes' }, DEFAULTS.personal_info, '');
  const plan = (f: Partial<FormFieldInfo>) => planFill([field(f)], profile, settings)[0];
  it('cleans "Required" markers', () => {
    expect(cleanLabel('First name* Required')).toBe('First name');
    expect(plan({ label: 'First name* Required' })).toMatchObject({ by: 'script', value: 'Jane' });
  });
  it('adds the country code when the field asks for it', () => {
    expect(plan({ kind: 'tel', label: 'Phone* Required Phone number with country code' })).toMatchObject({ value: '+44 7700 900123' });
    expect(plan({ kind: 'tel', label: 'Phone' })).toMatchObject({ value: '07700 900123' });
  });
  it('ticks consent boxes from the saved answers', () => {
    expect(plan({ kind: 'checkbox', label: 'Required. By submitting this application, I agree that I have read the privacy-policy (opens new window)' })).toMatchObject({ by: 'script', value: 'true' });
    expect(plan({ kind: 'checkbox', label: 'QA Apprenticeships can use my phone number for recruiting-related communication via SMS.' })).toMatchObject({ by: 'script', value: 'false' });
  });
  it('matches long residency questions', () => {
    expect(plan({ kind: 'radio', label: 'Have you lived in the UK and/or EU/EEA and/or British overseas territories for at least 3 years prior to the start date', options: ['Yes', 'No'] })).toMatchObject({ by: 'script', value: 'Yes' });
  });
});

describe('detectScore', () => {
  it('scores an application form above the default threshold', () => {
    const s = detectScore({ url: 'https://x.com/jobs/123/apply', hasFileInput: true, hasEmail: true, hasPhone: true, hasName: true, hasLocation: false, buttons: ['Submit application'], fieldCount: 8 }, ['apply', 'jobs']);
    expect(s).toBeGreaterThanOrEqual(6);
  });
  it('counts "You are applying for" headings and camelCase URL words', () => {
    const s = detectScore({ url: 'https://careers.x.org/members/modules/myprofile/?jobId=1014', hasFileInput: false, hasEmail: false, hasPhone: true, hasName: true, hasLocation: false, buttons: ['Save'], fieldCount: 6, headings: 'You are applying for Junior Partner' }, ['job']);
    expect(s).toBeGreaterThanOrEqual(6);
  });
  it('counts fields a saved answer fills, pre-filled or not', () => {
    const s = detectScore({ url: 'https://x.org/profile', hasFileInput: false, hasEmail: true, hasPhone: false, hasName: true, hasLocation: false, buttons: ['Save'], fieldCount: 8, matchedFields: 6 }, ['job']);
    expect(s).toBeGreaterThanOrEqual(6);
    const signup = detectScore({ url: 'https://x.org/register', hasFileInput: false, hasEmail: true, hasPhone: false, hasName: true, hasLocation: false, buttons: ['Register'], fieldCount: 5, matchedFields: 3 }, ['job']);
    expect(signup).toBeLessThan(6);
  });
  it('scores a login form low', () => {
    const s = detectScore({ url: 'https://x.com/login', hasFileInput: false, hasEmail: true, hasPhone: false, hasName: false, hasLocation: false, buttons: ['Sign in'], fieldCount: 2 }, ['apply']);
    expect(s).toBeLessThan(6);
  });
});

describe('cleanAiAnswers', () => {
  it('keeps only asked fields, valid options, and marks missing ones', () => {
    const fields = [
      { id: 'a', label: 'Q', kind: 'select' as const, options: ['Yes', 'No'], required: true },
      { id: 'b', label: 'Why us?', kind: 'textarea' as const, options: [], required: true },
      { id: 'c', label: 'DOB', kind: 'text' as const, options: [], required: true },
    ];
    const r = cleanAiAnswers({ answers: [{ id: 'a', value: 'Maybe', askUser: '' }, { id: 'b', value: 'Because', askUser: '' }, { id: 'zz', value: 'x', askUser: '' }] }, fields);
    expect(r).toEqual([
      { id: 'a', value: '', askUser: 'The AI could not answer it' },
      { id: 'b', value: 'Because', askUser: '' },
      { id: 'c', value: '', askUser: 'The AI could not answer it' },
    ]);
  });
});

describe('yes / no answers', () => {
  it('never go into a text box', () => {
    const profile = buildProfile({ ...DEFAULTS.extension_answers, fullTime: 'Yes', custom: [] }, DEFAULTS.personal_info, '');
    expect(planFill([field({ kind: 'textarea', label: 'Can you work full time? Why is this the right next step for you?' })], profile, settings)[0]).toMatchObject({ by: 'ai' });
    expect(planFill([field({ kind: 'radio', label: 'Can you work full time?', options: ['Yes', 'No'] })], profile, settings)[0]).toMatchObject({ by: 'script', value: 'Yes' });
  });
});

describe('equal opportunities questions', () => {
  const profile = buildProfile({ ...DEFAULTS.extension_answers, custom: [] }, { ...DEFAULTS.personal_info, age: '22', gender: 'Male', religion: 'Christianity', disability: 'No', genderSameAsBirth: 'Yes' }, '');
  const one = (p: Partial<FormFieldInfo>) => planFill([field(p)], profile, settings)[0];
  it('fills them from Personal Information', () => {
    expect(one({ kind: 'select', label: 'Please select your age range:', options: ['16-17', '18-24', '25-34', '65+'] })).toMatchObject({ by: 'script', value: '18-24' });
    expect(one({ kind: 'radio', label: 'How do you identify your gender?', options: ['Man', 'Woman', 'Non-binary'] })).toMatchObject({ by: 'script', value: 'Man' });
    expect(one({ kind: 'select', label: 'Gender Identity - Equal Ops', options: ['Female', 'Male'] })).toMatchObject({ by: 'script', value: 'Male' });
    expect(one({ kind: 'radio', label: "Do you indentify as Transgender? for the pupose of this question 'transgender' is defined as an indivual who lives", options: ['Yes', 'No', 'Prefer not to say'] })).toMatchObject({ by: 'script', value: 'No' });
    expect(one({ kind: 'radio', label: 'Do you consider yourself to have a disability according to the terms given in the Equality Act 2010?', options: ['Yes', 'No'] })).toMatchObject({ by: 'script', value: 'No' });
    expect(one({ kind: 'select', label: 'What is your religion or belief?', options: ['Buddhist', 'Christian (all denominations)', 'No religion'] })).toMatchObject({ by: 'script', value: 'Christian (all denominations)' });
    expect(one({ kind: 'checkbox', label: 'I have finished answering this section' })).toMatchObject({ by: 'script', value: 'true' });
  });
  it('picks "Prefer not to say" when nothing is saved', () => {
    expect(one({ kind: 'select', label: 'What was the occupation of your main household earner when you were aged 14 to 16?', options: ['Senior manager', 'Prefer not to say'] })).toMatchObject({ by: 'script', value: 'Prefer not to say' });
  });
});
