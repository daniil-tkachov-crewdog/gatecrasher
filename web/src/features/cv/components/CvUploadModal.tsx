// CV upload pop-up: drag-and-drop (or browse) one PDF/DOCX. Only one own CV is kept — a new upload replaces the old one.
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Button, Icon, Modal } from '@gatecrasher/design';
import type { CvFile } from '@gatecrasher/scripts/contracts';
import { api } from '../../../lib/api';

const ACCEPT = '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const isAllowed = (f: File) => /\.(pdf|docx)$/i.test(f.name);

export function CvUploadModal({ onClose, onSaved }: { onClose: () => void; onSaved: (cv: CvFile) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<CvFile | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.cv.uploaded().then(setCurrent, () => setCurrent(null));
  }, []);

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!isAllowed(f)) {
      setError('Only PDF or DOCX files are allowed.');
      return;
    }
    setError(null);
    setFile(f);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    pick(e.dataTransfer.files[0]);
  };

  const save = async () => {
    if (!file) return;
    setSaving(true);
    setError(null);
    try {
      onSaved(await api.cv.upload(file));
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not upload the CV.');
      setSaving(false);
    }
  };

  return (
    <Modal
      title="CV upload"
      onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => void save()} disabled={!file || saving}>{saving ? 'Saving…' : 'Save'}</Button></>}
    >
      <div className="gc-stack">
        <div
          role="button"
          tabIndex={0}
          className={`gc-dropzone ${dragging ? 'gc-dropzone--active' : ''}`}
          onClick={() => input.current?.click()}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') input.current?.click(); }}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <Icon name="file" size={28} />
          <span>{file ? file.name : 'Drop your CV here or click to browse'}</span>
          <span className="gc-muted">PDF or DOCX</span>
        </div>
        <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => pick(e.target.files?.[0])} />
        {error && <span className="gc-error-text">{error}</span>}
        {current && <p className="gc-muted" style={{ margin: 0 }}>Current CV: {current.fileName}</p>}
        <p className="gc-muted" style={{ margin: 0 }}>Only one CV is kept. Uploading a new one replaces the previous one.</p>
      </div>
    </Modal>
  );
}
