import { describe, expect, it } from 'vitest';
import { ADMIN_DEFAULTS } from '../../settings';
import { loadCandidateProfile, type CVProfile } from '../index';

const profile: CVProfile = {
  name: ' Jane ', phone: '1', email: '', linkedin: 'li/jane', location: 'London', nationality: '',
  experience: [{ jobTitle: 'Dev', companyName: 'Acme', location: '', companyDescription: '', role: 'Did things', aiGenerateRole: true, years: '2' }],
  education: '', certificates: '', languages: '', skills: ['TS', ' '], careerChangeMode: true,
};

describe('loadCandidateProfile', () => {
  it('returns {} without a profile', () => expect(loadCandidateProfile(null, ADMIN_DEFAULTS.cv().candidateFields).json).toBe('{}'));

  it('keeps ticked, non-empty fields and drops AI-generated roles', () => {
    const d = JSON.parse(loadCandidateProfile(profile, ADMIN_DEFAULTS.cv().candidateFields).json);
    expect(d.name).toBe('Jane');
    expect(d.email).toBeUndefined();
    expect(d.skills).toEqual(['TS']);
    expect(d.experience[0]).toEqual({ jobTitle: 'Dev', companyName: 'Acme', years: '2' });
  });

  it('marks AI roles for CV generation and respects unticked fields', () => {
    const r = loadCandidateProfile(profile, { ...ADMIN_DEFAULTS.cv().candidateFields, phone: false, careerChangeMode: false }, true);
    const d = JSON.parse(r.json);
    expect(d.phone).toBeUndefined();
    expect(d.experience[0].aiGenerateRole).toBe(true);
    expect(r.careerChangeMode).toBe(false);
  });
});
