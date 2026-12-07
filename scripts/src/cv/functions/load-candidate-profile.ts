import { CANDIDATE_FIELD_OPTIONS } from '../../shared/contracts';
import type { CandidateData, CandidateDataSettings, CVProfile } from '../types';

const EXP_KEYS = ['jobTitle', 'companyName', 'companyLocation', 'companyDescription', 'role', 'years'] as const;
const TEXT_KEYS = ['name', 'phone', 'email', 'linkedin', 'location', 'nationality', 'education', 'certificates', 'languages'] as const;

/**
 * "Get candidate's data": the ticked, non-empty CV fields as JSON for AI prompts.
 * `forCv` = true: experience blocks also carry "aiGenerateRole" (the CV prompt writes those bullets itself);
 * otherwise an AI-generated role is simply left out.
 */
export function loadCandidateProfile(profile: CVProfile | null, use: CandidateDataSettings, forCv = false): CandidateData {
  if (!profile) return { json: '{}', careerChangeMode: false };
  const out: Record<string, unknown> = {};
  for (const k of TEXT_KEYS) if (use[k] && profile[k]?.trim()) out[k] = profile[k].trim();
  const skills = (profile.skills ?? []).map((s) => s.trim()).filter(Boolean);
  if (use.skills && skills.length) out.skills = skills;
  const expKeys = CANDIDATE_FIELD_OPTIONS.map((o) => o.value).filter((k) => (EXP_KEYS as readonly string[]).includes(k) && use[k]);
  const experience = profile.experience
    .map((e) => {
      const src: Record<string, string> = {
        jobTitle: e.jobTitle,
        companyName: e.companyName,
        companyLocation: e.location,
        companyDescription: e.companyDescription,
        role: e.aiGenerateRole ? '' : e.role,
        years: e.years,
      };
      const block: Record<string, unknown> = Object.fromEntries(expKeys.map((k) => [k, src[k]?.trim()]).filter(([, v]) => v));
      if (forCv && use.role && e.aiGenerateRole) block.aiGenerateRole = true;
      return block;
    })
    .filter((e) => Object.keys(e).length);
  if (experience.length) out.experience = experience;
  return { json: JSON.stringify(out, null, 2), careerChangeMode: use.careerChangeMode && !!profile.careerChangeMode };
}
