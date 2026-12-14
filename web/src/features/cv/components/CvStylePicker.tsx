// CV tab → style picker: a live thumbnail of each CV style (the same HTML the PDF is printed from, filled with a
// sample CV). Click a card to choose it; "Preview" opens it full size.
import { useMemo, useState } from 'react';
import { Modal } from '@gatecrasher/design';
import { fill, useLabels } from '../../../lib/ui';
import { CV_STYLE_OPTIONS, cvToHtml, SAMPLE_CV, type CvStyle } from '@gatecrasher/scripts/cv-styles';

/** A4 at 96 dpi, in CSS pixels. */
const PAGE_W = 794;
const PAGE_H = 1123;

function Page({ html, scale, title }: { html: string; scale: number; title: string }) {
  return (
    <div className="gc-cv-page" style={{ width: PAGE_W * scale, height: PAGE_H * scale }}>
      <iframe title={title} srcDoc={html} sandbox="" tabIndex={-1} style={{ width: PAGE_W, height: PAGE_H, transform: `scale(${scale})` }} />
    </div>
  );
}

export function CvStylePicker({ value, onChange }: { value: CvStyle; onChange: (style: CvStyle) => void }) {
  const pages = useMemo(() => Object.fromEntries(CV_STYLE_OPTIONS.map((o) => [o.value, cvToHtml(SAMPLE_CV, o.value)])) as Record<CvStyle, string>, []);
  const [preview, setPreview] = useState<CvStyle | null>(null);
  const L = useLabels('cv');
  const previewOption = CV_STYLE_OPTIONS.find((o) => o.value === preview);

  return (
    <>
      <div className="gc-cv-styles" role="radiogroup" aria-label={L.styleTitle}>
        {CV_STYLE_OPTIONS.map((o) => (
          <div key={o.value} className={`gc-cv-style ${value === o.value ? 'gc-cv-style--active' : ''}`}>
            <button type="button" role="radio" aria-checked={value === o.value} className="gc-cv-style__pick" onClick={() => onChange(o.value)}>
              <Page html={pages[o.value]} scale={0.22} title={fill(L.styleName, { name: o.label })} />
              <span className="gc-cv-style__label">{o.label}</span>
              <span className="gc-muted gc-cv-style__desc">{o.description}</span>
            </button>
            <button type="button" className="gc-link gc-cv-style__preview" onClick={() => setPreview(o.value)}>{L.stylePreview}</button>
          </div>
        ))}
      </div>

      {preview && previewOption && (
        <Modal title={fill(L.styleName, { name: previewOption.label })} onClose={() => setPreview(null)} wide>
          <div className="gc-cv-preview">
            <Page html={pages[preview]} scale={0.8} title={`${previewOption.label} CV style preview`} />
          </div>
        </Modal>
      )}
    </>
  );
}
