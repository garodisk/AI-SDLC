import * as Tooltip from '@radix-ui/react-tooltip';
import { Outlet } from 'react-router';
import { Sidebar } from './Sidebar';

export function AppShell() {
  return (
    <Tooltip.Provider delayDuration={300}>
      <div className="app">
        <Sidebar />
        <main className="main">
          <Outlet />
        </main>
      </div>
    </Tooltip.Provider>
  );
}
