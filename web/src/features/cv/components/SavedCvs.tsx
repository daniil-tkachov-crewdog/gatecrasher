// List of saved CVs (opens the PDF in the browser's own viewer). Moved from Account → Storage.
import { useEffect, useState } from 'react';
import { EmptyState, Modal } from '@gatecrasher/design';
import type { CvFile } from '@gatecrasher/scripts/contracts';
import { api } from '../../../lib/api';
import { useLabels } from '../../../lib/ui';

const when = (ms: number) => new Date(ms).toLocaleString();

export function SavedCvs() {
  const [cvs, setCvs] = useState<CvFile[] | null>(null);
  const L = useLabels('cv');
  const [error, setError] = useState<string | null>(null);
  const [openCv, setOpenCv] = useState<{ file: CvFile; url?: string; error?: string } | null>(null);

  useEffect(() => {
    api.account.cvs().then(setCvs, (e: Error) => setError(e.message));
  }, []);

  const viewCv = async (file: CvFile) => {
    setOpenCv({ file });
    try {
      setOpenCv({ file, url: (await api.account.cvUrl(file.id)).url });
    } catch (e) {
      setOpenCv({ file, error: e instanceof Error ? e.message : L.openError });
    }
  };

  if (error) return <p className="gc-error-text">{error}</p>;
  if (cvs === null) return <EmptyState>{L.loading}</EmptyState>;

  return (
    <>
      {cvs.length === 0 ? (
        <div className="gc-card gc-muted">{L.noCvs}</div>
      ) : (
        <div className="gc-table-wrap gc-table-scroll">
          <table className="gc-table" style={{ minWidth: 560 }}>
            <thead><tr><th>{L.colFile}</th><th>{L.colJob}</th><th>{L.colCreated}</th></tr></thead>
            <tbody>
              {cvs.map((f) => (
                <tr key={f.id}>
                  <td><button type="button" className="gc-link gc-truncate" onClick={() => void viewCv(f)}>{f.fileName}</button></td>
                  <td className="gc-muted"><div className="gc-truncate" title={f.jobDescription}>{f.jobDescription || '—'}</div></td>
                  <td className="gc-muted gc-nowrap">{when(f.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {openCv && (
        <Modal
          title={openCv.file.fileName}
          onClose={() => setOpenCv(null)}
          wide
          footer={openCv.url && <a className="gc-btn" href={openCv.url} target="_blank" rel="noopener noreferrer">{L.openNewTab}</a>}
        >
          {openCv.error ? (
            <p className="gc-error-text">{openCv.error}</p>
          ) : openCv.url && /\.docx$/i.test(openCv.file.fileName) ? (
            <p className="gc-muted">{L.docxNoPreview}</p>
          ) : openCv.url ? (
            <iframe className="gc-pdf-frame" src={openCv.url} title={openCv.file.fileName} />
          ) : (
            <EmptyState>{L.loading}</EmptyState>
          )}
        </Modal>
      )}
    </>
  );
}
