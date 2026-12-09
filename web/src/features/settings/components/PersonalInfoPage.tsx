// Account → Personal Information: answers to personal / diversity questions that application forms ask, so the AI can
// fill them in. Ported from Job Spammer PersonalInfoScreen.tsx.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, EmptyState, Icon, PageHeader, TextField } from '@gatecrasher/design';
import type { PersonalInfo } from '@gatecrasher/scripts/contracts';
import { api } from '../../../lib/api';

const FIELDS: { key: keyof PersonalInfo; label: string; placeholder?: string }[] = [
  { key: 'linkedin', label: 'LinkedIn profile', placeholder: 'https://www.linkedin.com/in/your-name' },
  { key: 'gender', label: 'Gender' },
  { key: 'genderSameAsBirth', label: 'Is your gender the same as assigned at birth?', placeholder: 'Yes / No / Prefer not to say' },
  { key: 'pronouns', label: 'Pronouns', placeholder: 'e.g. he/him, she/her, they/them' },
  { key: 'sexuality', label: 'Sexuality', placeholder: 'e.g. Straight, Gay, Lesbian, Bisexual' },
  { key: 'nationality', label: 'Nationality' },
  { key: 'ethnicity', label: 'Ethnicity / Race' },
  { key: 'age', label: 'Age' },
  { key: 'religion', label: 'Religion' },
  { key: 'maritalStatus', label: 'Marital status' },
  { key: 'disability', label: 'Disability', placeholder: 'Yes / No / Prefer not to say' },
  { key: 'veteranStatus', label: 'Veteran status', placeholder: 'Yes / No / Prefer not to say' },
  { key: 'caringResponsibilities', label: 'Caring responsibilities', placeholder: 'e.g. Parent, carer, none' },
  { key: 'socioEconomicBackground', label: 'Socio-economic background', placeholder: 'e.g. type of school attended, parents went to university' },
];

export function PersonalInfoPage() {
  const [info, setInfo] = useState<PersonalInfo | null>(null);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.account.personalInfo().then(setInfo, (e: Error) => setError(e.message));
  }, []);

  const save = async () => {
    if (!info) return;
    setState('saving');
    setError(null);
    try {
      setInfo(await api.account.savePersonalInfo(info));
      setState('saved');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState('idle');
    }
  };

  return (
    <>
      <PageHeader title="Personal Information" description="Answers to personal questions in application forms." actions={<Link to=".." relative="path" className="gc-btn"><Icon name="back" />Back</Link>} />
      <div className="gc-stack" style={{ gap: 20 }}>
        <div className="gc-callout">
          Many companies ask these (frankly ridiculous) personal questions in their application forms. That's the only reason we ask you to fill them in
          here: so AI can tick the right boxes for you automatically. Leave any field empty and AI will choose "Prefer not to say" where it can.
        </div>
        {!info ? (
          <EmptyState>{error ?? 'Loading…'}</EmptyState>
        ) : (
          <>
            <Card>
              <div className="gc-grid-2">
                {FIELDS.map((f) => (
                  <TextField
                    key={f.key}
                    label={f.label}
                    placeholder={f.placeholder}
                    value={info[f.key]}
                    onChange={(e) => {
                      setInfo({ ...info, [f.key]: e.target.value });
                      setState('idle');
                    }}
                  />
                ))}
              </div>
            </Card>
            <div className="gc-row" style={{ justifyContent: 'flex-end' }}>
              {error && <span className="gc-error-text">{error}</span>}
              {state === 'saved' && <span className="gc-text--success">Saved</span>}
              <Button variant="primary" onClick={() => void save()} disabled={state === 'saving'}>{state === 'saving' ? 'Saving…' : 'Save'}</Button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
