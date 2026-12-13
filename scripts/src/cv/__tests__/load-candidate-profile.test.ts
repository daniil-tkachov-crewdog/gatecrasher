import { describe, expect, it } from 'vitest';
import { cvContact, loadCandidateProfile } from '../index';

describe('loadCandidateProfile', () => {
  it("returns '' without a profile", () => expect(loadCandidateProfile(null).json).toBe(''));
  it('returns the uploaded CV text', () => expect(loadCandidateProfile({ cvText: ' Jane Doe\nDev ', customizeCv: true, cvStyle: 'classic' }).json).toBe('Jane Doe\nDev'));
});

describe('cvContact', () => {
  it('reads name, phone, email and LinkedIn from the CV text', () => {
    const c = cvContact('Curriculum Vitae:\nJane Doe\nLondon · +44 7700 900123 · jane.doe@mail.com\nlinkedin.com/in/jane-doe\n\nExperience');
    expect(c).toEqual({ name: 'Jane Doe', phone: '+44 7700 900123', email: 'jane.doe@mail.com', linkedin: 'linkedin.com/in/jane-doe' });
  });
  it("returns '' for what is missing", () => expect(cvContact('')).toEqual({ name: '', phone: '', email: '', linkedin: '' }));
});
