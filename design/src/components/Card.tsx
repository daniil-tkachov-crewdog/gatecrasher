import type { ReactNode } from 'react';

export function Card({ title, description, actions, children }: { title?: string; description?: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <section className="gc-card">
      {(title || actions) && (
        <div className="gc-row" style={{ justifyContent: 'space-between' }}>
          {title && <h3 className="gc-card__title">{title}</h3>}
          {actions}
        </div>
      )}
      {description && <p className="gc-card__desc">{description}</p>}
      {children}
    </section>
  );
}
