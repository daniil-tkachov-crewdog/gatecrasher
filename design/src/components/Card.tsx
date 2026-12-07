import type { ReactNode } from 'react';

export function Card({ title, description, actions, children }: { title?: string; description?: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <section className="gc-card">
      {(title || description || actions) && (
        <div className="gc-card__head">
          <div style={{ minWidth: 0 }}>
            {title && <h2 className="gc-card__title">{title}</h2>}
            {description && <p className="gc-card__desc">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}
