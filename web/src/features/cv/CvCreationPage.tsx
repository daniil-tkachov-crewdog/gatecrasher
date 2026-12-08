// CV tab → CV creation: the user's base profile (contacts, experience blocks, skills, education, certificates, languages,
// career change mode) used to generate a tailored CV for each job. Ported from Job Spammer CVScreen.tsx.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, ChipInput, EmptyState, Icon, PageHeader, Switch, TextArea, TextField } from '@gatecrasher/design';
import type { CVExperience, CVProfile } from '@gatecrasher/scripts/contracts';
import { api } from '../../lib/api';
import { CvStylePicker } from './components/CvStylePicker';

type TextKey = 'name' | 'phone' | 'email' | 'linkedin' | 'location' | 'nationality' | 'education' | 'certificates' | 'languages';

const EMPTY_EXPERIENCE: CVExperience = { jobTitle: '', companyName: '', location: '', companyDescription: '', role: '', aiGenerateRole: false, years: '' };
const REQUIRED: TextKey[] = ['name', 'phone'];
const CAREER_CHANGE_HELP =
  'In this mode AI generates your CV assuming you have no experience in the field you are applying for, so it builds the best possible career change CV.';

function Err({ msg }: { msg: string | undefined }) {
  return msg ? <span className="gc-error-text">{msg}</span> : null;
}

export function CvCreationPage() {
  const [profile, setProfile] = useState<CVProfile | null>(null);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    api.cv.profile().then(setProfile, (e: Error) => setLoadError(e.message));
  }, []);

  const header = (
    <PageHeader
      title="CV creation"
      description="Your base details. The app will tailor a CV to each job from these."
      actions={<Link to=".." relative="path" className="gc-btn"><Icon name="back" />Back</Link>}
    />
  );
  if (!profile) return <>{header}<EmptyState>{loadError ?? 'Loading…'}</EmptyState></>;
  const p = profile;

  const update = (patch: Partial<CVProfile>) => {
    setProfile({ ...p, ...patch });
    setState('idle');
  };
  const field = (key: TextKey) => ({
    value: p[key],
    onChange: (e: { target: { value: string } }) => {
      update({ [key]: e.target.value });
      setErrors((x) => ({ ...x, [key]: undefined }));
    },
  });
  const setExp = (i: number, patch: Partial<CVExperience>) => {
    update({ experience: p.experience.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
    if ('jobTitle' in patch) setErrors((x) => ({ ...x, [`jobTitle${i}`]: undefined }));
  };
  const removeExp = (i: number) => {
    update({ experience: p.experience.filter((_, j) => j !== i) });
    setErrors((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith('jobTitle'))));
  };

  const save = async () => {
    const missing: Record<string, string> = Object.fromEntries(REQUIRED.filter((k) => !p[k].trim()).map((k) => [k, 'Required']));
    p.experience.forEach((e, i) => {
      if (!e.jobTitle.trim()) missing[`jobTitle${i}`] = 'Required';
    });
    setErrors(missing);
    if (Object.keys(missing).length) return;
    setState('saving');
    setSaveError(null);
    try {
      setProfile(await api.cv.saveProfile(p));
      setState('saved');
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
      setState('idle');
    }
  };

  return (
    <>
      {header}
      <div className="gc-stack" style={{ gap: 24 }}>
        <Card title="Details">
          <div className="gc-grid-2">
            <div className="gc-field"><TextField label="Name *" {...field('name')} /><Err msg={errors.name} /></div>
            <div className="gc-field"><TextField label="Phone number *" type="tel" {...field('phone')} /><Err msg={errors.phone} /></div>
            <TextField label="Email" type="email" {...field('email')} />
            <TextField label="LinkedIn profile" placeholder="https://www.linkedin.com/in/your-name" {...field('linkedin')} />
            <TextField label="Location" {...field('location')} />
            <TextField label="Nationality" {...field('nationality')} />
          </div>
        </Card>

        <section className="gc-stack">
          <h2 className="gc-section-title">Experience</h2>
          {p.experience.map((exp, i) => (
            <Card
              key={i}
              title={i === 0 ? 'Latest company' : `Previous company ${i}`}
              actions={p.experience.length > 1 && <Button variant="ghost" onClick={() => removeExp(i)} aria-label="Remove company">Remove</Button>}
            >
              <div className="gc-stack">
                <div className="gc-grid-2">
                  <div className="gc-field"><TextField label="Job title *" value={exp.jobTitle} onChange={(e) => setExp(i, { jobTitle: e.target.value })} /><Err msg={errors[`jobTitle${i}`]} /></div>
                  <TextField label="Company name" value={exp.companyName} onChange={(e) => setExp(i, { companyName: e.target.value })} />
                  <TextField label="Location" value={exp.location} onChange={(e) => setExp(i, { location: e.target.value })} />
                  <TextField label="Years at the company" type="number" min={0} step={0.5} value={exp.years} onChange={(e) => setExp(i, { years: e.target.value })} />
                </div>
                <TextArea label="What the company does" value={exp.companyDescription} onChange={(e) => setExp(i, { companyDescription: e.target.value })} />
                <TextArea
                  label="Describe your role there"
                  value={exp.role}
                  disabled={exp.aiGenerateRole}
                  placeholder={exp.aiGenerateRole ? 'AI will generate this' : undefined}
                  onChange={(e) => setExp(i, { role: e.target.value })}
                />
                <Switch label="Let AI generate this" checked={exp.aiGenerateRole} onChange={(e) => setExp(i, { aiGenerateRole: e.target.checked })} />
              </div>
            </Card>
          ))}
          <button type="button" className="gc-add-block" onClick={() => update({ experience: [...p.experience, EMPTY_EXPERIENCE] })}><Icon name="plus" />Add previous company</button>
        </section>

        <Card title="Skills" description="Every skill you add goes on the CV. AI adds more skills on top for each job.">
          <ChipInput label="Skill" placeholder="e.g. Project management" values={p.skills} onChange={(skills) => update({ skills })} />
        </Card>

        <Card title="More">
          <div className="gc-stack">
            <TextArea label="Education" {...field('education')} />
            <TextArea label="Certificates" {...field('certificates')} />
            <TextArea label="Languages" rows={2} {...field('languages')} />
          </div>
        </Card>

        <Card>
          <Switch label="Career change mode" hint={CAREER_CHANGE_HELP} checked={p.careerChangeMode} onChange={(e) => update({ careerChangeMode: e.target.checked })} />
        </Card>

        <Card title="CV style" description="Every CV generated for your applications uses this style.">
          <CvStylePicker value={p.cvStyle} onChange={(cvStyle) => update({ cvStyle })} />
        </Card>

        <div className="gc-row" style={{ justifyContent: 'flex-end' }}>
          {saveError && <span className="gc-error-text">{saveError}</span>}
          {Object.values(errors).some(Boolean) && <span className="gc-error-text">Fill in the required fields.</span>}
          {state === 'saved' && <span className="gc-text--success">Saved</span>}
          <Button variant="primary" onClick={() => void save()} disabled={state === 'saving'}>{state === 'saving' ? 'Saving…' : 'Save'}</Button>
        </div>
      </div>
    </>
  );
}
