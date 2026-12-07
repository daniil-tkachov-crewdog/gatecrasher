// Centered dialog over a dimmed backdrop. Closes on backdrop click, Escape or the × button.
// Ported from Job Spammer src/ui/components/Modal.tsx.
import { useEffect, type ReactNode } from 'react';

export interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Wider window, e.g. for the PDF viewer. */
  wide?: boolean;
  footer?: ReactNode;
}

export function Modal({ title, onClose, children, wide, footer }: ModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="gc-modal-backdrop" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`gc-modal ${wide ? 'gc-modal--wide' : ''}`} onMouseDown={(e) => e.stopPropagation()}>
        <header className="gc-modal__header">
          <h2>{title}</h2>
          <button type="button" className="gc-modal__close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="gc-modal__body">{children}</div>
        {footer && <footer className="gc-modal__footer">{footer}</footer>}
      </div>
    </div>
  );
}
