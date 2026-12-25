import * as Tooltip from '@radix-ui/react-tooltip';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { Sidebar } from './Sidebar';

function renderAt(path: string) {
  return render(
    <Tooltip.Provider>
      <MemoryRouter initialEntries={[path]}>
        <Sidebar />
      </MemoryRouter>
    </Tooltip.Provider>,
  );
}

const sections = () => within(screen.getByRole('navigation', { name: 'Sections' }));

describe('Sidebar', () => {
  afterEach(() => vi.useRealTimers());

  it('links to the five sections, in order', () => {
    renderAt('/');
    expect(
      sections()
        .getAllByRole('link')
        .map((link) => [link.getAttribute('aria-label'), link.getAttribute('href')]),
    ).toEqual([
      ['Dashboard', '/'],
      ['Pipeline', '/pipeline'],
      ['Deals', '/deals'],
      ['Contacts', '/contacts'],
      ['Organizations', '/organizations'],
    ]);
  });

  it('shows the Accountable wordmark', () => {
    renderAt('/');
    expect(screen.getByText('Accountable')).toBeInTheDocument();
  });

  it.each([
    ['/', 'Dashboard'],
    ['/pipeline', 'Pipeline'],
    ['/deals', 'Deals'],
    ['/contacts', 'Contacts'],
    ['/organizations', 'Organizations'],
  ])('marks only %s as the current section, %s', (path, current) => {
    renderAt(path);
    const marked = sections().getAllByRole('link', { current: 'page' });
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveAccessibleName(current);
  });

  it("keeps a section current on that section's record pages", () => {
    renderAt('/deals/7');
    expect(sections().getByRole('link', { name: 'Deals' })).toHaveAttribute('aria-current', 'page');
    expect(sections().getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
  });

  it("shows today's date", () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T10:00:00') });
    renderAt('/');
    expect(screen.getByText('Wed 23 Dec 2026')).toBeInTheDocument();
  });

  it('shows each section name in a tooltip when its link is focused, for the icon rail', async () => {
    renderAt('/');
    const user = userEvent.setup();
    await user.tab();
    expect(sections().getByRole('link', { name: 'Dashboard' })).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Dashboard');
  });
});
