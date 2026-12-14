// CV tab: drag-and-drop (or browse) one PDF/DOCX, uploaded at once. Only one own CV is kept — a new upload replaces the old one.
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Icon } from '@gatecrasher/design';
import type { CvFile } from '@gatecrasher/scripts/contracts';
import { api } from '../../../lib/api';
import { fill, useLabels } from '../../../lib/ui';

const ACCEPT = '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const isAllowed = (f: File) => /\.(pdf|docx)$/i.test(f.name);

export function CvUpload({ onSaved }: { onSaved: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [current, setCurrent] = useState<CvFile | null>(null);
  const [saving, setSaving] = useState(false);
  const L = useLabels('cv');

  useEffect(() => {
    api.cv.uploaded().then(setCurrent, () => setCurrent(null));
  }, []);

  const upload = async (f: File | undefined) => {
    if (!f || saving) return;
    if (!isAllowed(f)) {
      setError(L.onlyPdfDocx);
      return;
    }
    setSaving(true);
    setError(null);
    setWarning(null);
    try {
      const saved = await api.cv.upload(f);
      setCurrent(saved);
      if (!saved.hasText) setWarning(L.noText);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : L.uploadError);
    } finally {
      setSaving(false);
      if (input.current) input.current.value = '';
    }
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void upload(e.dataTransfer.files[0]);
  };

  return (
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
        <span>{saving ? L.uploading : current ? fill(L.yourCv, { file: current.fileName }) : L.drop}</span>
        <span className="gc-muted">{current ? L.replaceHint : L.formats}</span>
      </div>
      <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => void upload(e.target.files?.[0])} />
      {error && <span className="gc-error-text">{error}</span>}
      {warning && <span className="gc-error-text">{warning}</span>}
    </div>
  );
}
