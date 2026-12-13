// CV tab: the user's own CV (one upload for every application) and the "Customise CV" switch — on: AI tailors the CV
// to each job (in the chosen style); off: the uploaded CV is sent as it is. Below, every saved CV.
import { useEffect, useState } from 'react';
import { Card, EmptyState, PageHeader, Switch } from '@gatecrasher/design';
import type { CVProfile } from '@gatecrasher/scripts/contracts';
import { api } from '../../lib/api';
import { CvStylePicker } from './components/CvStylePicker';
import { CvUpload } from './components/CvUpload';
import { SavedCvs } from './components/SavedCvs';

const CUSTOMISE_HELP = 'On: the app tailors your CV to each job before applying. Off: your original CV is sent with every application.';

export function CvPage() {
  const [listKey, setListKey] = useState(0);
  const [profile, setProfile] = useState<CVProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.cv.profile().then(setProfile, (e: Error) => setError(e.message));
  }, []);

  const save = async (patch: Partial<Pick<CVProfile, 'customizeCv' | 'cvStyle'>>) => {
    if (!profile) return;
    const prev = profile;
    const next = { ...profile, ...patch };
    setProfile(next);
    setError(null);
    try {
      setProfile(await api.cv.saveProfile({ customizeCv: next.customizeCv, cvStyle: next.cvStyle }));
    } catch (e) {
      setProfile(prev);
      setError(e instanceof Error ? e.message : 'Could not save.');
    }
  };

  return (
    <>
      <PageHeader title="CV" description="Upload your CV once. The app uses it for every application." />
      <div className="gc-stack" style={{ gap: 24 }}>
        <CvUpload onSaved={() => setListKey((k) => k + 1)} />

        {profile ? (
          <Card>
            <Switch label="Customise CV for each job" hint={CUSTOMISE_HELP} checked={profile.customizeCv} onChange={(e) => void save({ customizeCv: e.target.checked })} />
          </Card>
        ) : (
          <EmptyState>{error ?? 'Loading…'}</EmptyState>
        )}
        {profile && error && <span className="gc-error-text">{error}</span>}

        {profile?.customizeCv && (
          <Card title="CV style" description="Every customised CV uses this style.">
            <CvStylePicker value={profile.cvStyle} onChange={(cvStyle) => void save({ cvStyle })} />
          </Card>
        )}
      </div>

      <section className="gc-stack" style={{ marginTop: 32 }}>
        <h2 className="gc-section-title">Saved CVs</h2>
        <SavedCvs key={listKey} />
      </section>
    </>
  );
}
