import type { ReactNode } from 'react';

/** Says what's missing and offers the action. */
export function EmptyState({
  children,
  action,
  accent,
}: {
  children: ReactNode;
  action?: ReactNode;
  accent?: string;
}) {
  return (
    <div className="empty">
      {accent && <span className="accent">{accent}</span>}
      {children} {action}
    </div>
  );
}

export function Loading({ what }: { what: string }) {
  return (
    <p className="empty" role="status">
      Loading {what}…
    </p>
  );
}

export function LoadError({ error }: { error: Error }) {
  return (
    <p className="form-error" role="alert">
      {error.message}
    </p>
  );
}
