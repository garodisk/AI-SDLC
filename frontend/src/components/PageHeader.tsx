import type { ReactNode } from 'react';
import { ThemeToggle } from './ThemeToggle';

export function PageHeader({
  title,
  sub,
  actions,
  before,
}: {
  title?: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  before?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div>
        {before}
        {title && <h1>{title}</h1>}
        {sub && <p className="sub">{sub}</p>}
      </div>
      <div className="actions">
        {actions}
        <ThemeToggle />
      </div>
    </header>
  );
}
