// CV upload pop-up: drag-and-drop (or browse) one PDF/DOCX. Only one own CV is kept — a new upload replaces the old one.
// UI only for now: saving is not wired to the backend yet.
import { useRef, useState, type DragEvent } from 'react';
import { Button, Icon, Modal } from '@gatecrasher/design';

const ACCEPT = '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const isAllowed = (f: File) => /\.(pdf|docx)$/i.test(f.name);

export function CvUploadModal({ onClose }: { onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  // TODO: upload to the backend (replacing any previously uploaded CV).
  const save = () => onClose();

  return (
    <Modal
      title="CV upload"
      onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={!file}>Save</Button></>}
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
        <p className="gc-muted" style={{ margin: 0 }}>Only one CV is kept. Uploading a new one replaces the previous one.</p>
      </div>
    </Modal>
  );
}
