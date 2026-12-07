// /api/cv — CV tab: the candidate's base profile used to generate tailored CVs.
// Ported from Job Spammer core/cv/cvStore.ts. Generated CVs are listed under /api/account/storage/cvs.
import type { FastifyPluginAsync } from 'fastify';
import { resolveSection } from '@gatecrasher/scripts/settings';
import { userStore } from '../lib/store.js';

/** Fields that must be filled before the profile is saved (same as the desktop app). */
const REQUIRED = ['name', 'phone'] as const;

export const cvRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', app.requireAuth);

  app.get('/profile', async (req) => userStore(app.supabase!, req.user!.id).get('cv_profile'));

  app.put('/profile', async (req, reply) => {
    const s = userStore(app.supabase!, req.user!.id);
    const profile = resolveSection('cv_profile', req.body);
    const missing = [...REQUIRED.filter((k) => !profile[k].trim()), ...profile.experience.flatMap((e, i) => (e.jobTitle.trim() ? [] : [`experience.${i}.jobTitle`]))];
    if (missing.length) return reply.code(400).send({ error: `Required: ${missing.join(', ')}` });
    const saved = await s.put('cv_profile', profile);
    await s.log('CV profile saved', `${saved.experience.length} compan${saved.experience.length === 1 ? 'y' : 'ies'}, ${saved.skills.length} skills, career change mode ${saved.careerChangeMode ? 'on' : 'off'}`);
    return saved;
  });
};
