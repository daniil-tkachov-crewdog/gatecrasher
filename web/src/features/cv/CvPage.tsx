// CV tab: choose how CVs are made — "CV creation" (AI tailors a CV per job from the profile) or "CV upload" (the user's
// own CV for every application) — and below, every saved CV (moved here from Account → Storage).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon, PageHeader } from '@gatecrasher/design';
import { CvUploadModal } from './components/CvUploadModal';
import { SavedCvs } from './components/SavedCvs';

export function CvPage() {
  const [uploadOpen, setUploadOpen] = useState(false);
  const [listKey, setListKey] = useState(0);

  return (
    <>
      <PageHeader title="CV" />
      <div className="gc-stack" style={{ gap: 12 }}>
        <Link to="creation" className="gc-menu-item">
          <span>
            <span className="gc-menu-item__label">CV creation</span>
            <span className="gc-muted gc-menu-item__desc">Set up your details so a CV is generated for each application.</span>
          </span>
          <span className="gc-muted"><Icon name="forward" size={20} /></span>
        </Link>
        <button type="button" className="gc-menu-item gc-menu-item--button" onClick={() => setUploadOpen(true)}>
          <span>
            <span className="gc-menu-item__label">CV upload</span>
            <span className="gc-muted gc-menu-item__desc">Use your own CV (PDF or DOCX) for every application.</span>
          </span>
          <span className="gc-muted"><Icon name="forward" size={20} /></span>
        </button>
      </div>

      <section className="gc-stack" style={{ marginTop: 32 }}>
        <h2 className="gc-section-title">Saved CVs</h2>
        <SavedCvs key={listKey} />
      </section>

      {uploadOpen && <CvUploadModal onClose={() => setUploadOpen(false)} onSaved={() => setListKey((k) => k + 1)} />}
    </>
  );
}
