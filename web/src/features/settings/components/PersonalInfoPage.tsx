// Account → Personal Information: answers to personal / diversity questions that application forms ask, so the AI can
// fill them in. Ported from Job Spammer PersonalInfoScreen.tsx.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, EmptyState, Icon, PageHeader, TextField } from '@gatecrasher/design';
import type { PersonalInfo } from '@gatecrasher/scripts/contracts';
import { api } from '../../../lib/api';
import { useLabels } from '../../../lib/ui';

const FIELDS = [
  'linkedin', 'gender', 'genderSameAsBirth', 'pronouns', 'sexuality', 'nationality', 'ethnicity', 'age', 'religion',
  'maritalStatus', 'disability', 'veteranStatus', 'caringResponsibilities', 'socioEconomicBackground',
] as const satisfies readonly (keyof PersonalInfo)[];

export function PersonalInfoPage() {
  const [info, setInfo] = useState<PersonalInfo | null>(null);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);
  const L = useLabels('personal');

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
      <PageHeader title={L.title} description={L.description} actions={<Link to=".." relative="path" className="gc-btn"><Icon name="back" />{L.back}</Link>} />
      <div className="gc-stack" style={{ gap: 20 }}>
        <div className="gc-callout">
          {L.callout}
        </div>
        {!info ? (
          <EmptyState>{error ?? L.loading}</EmptyState>
        ) : (
          <>
            <Card>
              <div className="gc-grid-2">
                {FIELDS.map((f) => (
                  <TextField
                    key={f}
                    label={L[f]}
                    placeholder={L[`${f}Placeholder`]}
                    value={info[f]}
                    onChange={(e) => {
                      setInfo({ ...info, [f]: e.target.value });
                      setState('idle');
                    }}
                  />
                ))}
              </div>
            </Card>
            <div className="gc-row" style={{ justifyContent: 'flex-end' }}>
              {error && <span className="gc-error-text">{error}</span>}
              {state === 'saved' && <span className="gc-text--success">{L.saved}</span>}
              <Button variant="primary" onClick={() => void save()} disabled={state === 'saving'}>{state === 'saving' ? L.saving : L.save}</Button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
