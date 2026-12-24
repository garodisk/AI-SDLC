import type { ReactNode } from 'react';

export function Panel({
  title,
  hint,
  actions,
  className = '',
  children,
  labelledBy,
}: {
  title?: ReactNode;
  hint?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
  labelledBy?: string;
}) {
  const headingId =
    labelledBy ??
    (typeof title === 'string' ? `panel-${title.toLowerCase().replace(/\W+/g, '-')}` : undefined);
  return (
    <section className={`panel ${className}`} aria-labelledby={title ? headingId : undefined}>
      {(title || actions) && (
        <div className="panel-head">
          {title && <h2 id={headingId}>{title}</h2>}
          {(hint || actions) && (
            <div className="actions">
              {hint && <span className="hint">{hint}</span>}
              {actions}
            </div>
          )}
        </div>
      )}
      {children}
    </section>
  );
}
