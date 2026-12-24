import * as Tooltip from '@radix-ui/react-tooltip';
import { Briefcase, Building, Kanban, LayoutDashboard, Users, type LucideIcon } from 'lucide-react';
import { NavLink } from 'react-router';
import { format } from 'date-fns';

const LINKS: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/pipeline', label: 'Pipeline', icon: Kanban },
  { to: '/deals', label: 'Deals', icon: Briefcase },
  { to: '/contacts', label: 'Contacts', icon: Users },
  { to: '/organizations', label: 'Organizations', icon: Building },
];

/** The Midnight sidebar. Below 1440px wide, CSS turns it into a 72px icon rail with tooltips. */
export function Sidebar() {
  return (
    <aside className="side">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          A
        </span>
        <span className="brand-text">Accountable</span>
      </div>
      <nav className="nav" aria-label="Sections">
        {LINKS.map(({ to, label, icon: Icon }) => (
          <Tooltip.Root key={to}>
            <Tooltip.Trigger asChild>
              <NavLink to={to} end={to === '/'} aria-label={label}>
                <Icon size={18} />
                <span className="nav-label">{label}</span>
              </NavLink>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Content className="tooltip rail-only" side="right" sideOffset={10}>
                {label}
              </Tooltip.Content>
            </Tooltip.Portal>
          </Tooltip.Root>
        ))}
      </nav>
      <div className="side-foot">{format(new Date(), 'EEE d MMM yyyy')}</div>
    </aside>
  );
}
