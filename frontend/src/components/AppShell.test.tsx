import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AppShell } from './AppShell';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<h1>Dashboard page</h1>} />
          <Route path="contacts" element={<h1>Contacts page</h1>} />
          <Route path="deals" element={<h1>Deals page</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('AppShell', () => {
  it('shows the sidebar beside the page for the current route', () => {
    renderAt('/deals');
    expect(screen.getByRole('navigation', { name: 'Sections' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toContainElement(
      screen.getByRole('heading', { name: 'Deals page' }),
    );
  });

  it('does not put the sidebar inside the main area', () => {
    renderAt('/');
    expect(screen.getByRole('main')).not.toContainElement(
      screen.getByRole('navigation', { name: 'Sections' }),
    );
  });

  it('changes the page, and the current section, when a sidebar link is followed', async () => {
    renderAt('/');
    const user = userEvent.setup();
    expect(screen.getByRole('heading', { name: 'Dashboard page' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Contacts' }));

    expect(screen.getByRole('heading', { name: 'Contacts page' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Dashboard page' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Contacts' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
  });
});
