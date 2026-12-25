import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router';
import { vi } from 'vitest';
import type { Deal } from '../../api/deals';
import { deal } from '../../test/fixtures';
import { renderWithApp } from '../../test/render';
import { CardMenu } from './CardMenu';
import { DealCard } from './DealCard';

beforeEach(() => vi.setSystemTime(new Date(2026, 11, 23)));
afterEach(() => vi.useRealTimers());

const Where = () => <p>At {useLocation().pathname}</p>;

function renderCard(shown: Deal, handlers = { onEdit: vi.fn(), onDelete: vi.fn() }) {
  const menu = <CardMenu deal={shown} onMove={vi.fn()} {...handlers} />;
  renderWithApp(
    <Routes>
      <Route path="/" element={<DealCard deal={shown} menu={menu} dragDisabled={false} />} />
      <Route path="*" element={<Where />} />
    </Routes>,
  );
  return { ...handlers, user: userEvent.setup() };
}

const theCard = (name = 'Annual renewal') =>
  screen.getByRole('button', { name: new RegExp(`^${name},`) });

describe('DealCard', () => {
  it('shows the deal: name, organization, value, probability and close date', () => {
    renderCard(
      deal({
        name: 'Annual renewal',
        organization_name: 'Northwind Labs',
        value: 48500,
        probability: 75,
        close_date: '2026-12-31',
      }),
    );
    const card = within(theCard());
    expect(card.getByRole('heading', { level: 3, name: 'Annual renewal' })).toBeInTheDocument();
    expect(card.getByText('Northwind Labs')).toBeInTheDocument();
    expect(card.getByText('$48,500')).toBeInTheDocument();
    expect(card.getByText('75%')).toBeInTheDocument();
    expect(card.getByText('31 Dec')).toBeInTheDocument();
  });

  it('shows the year of a close date in another year', () => {
    renderCard(deal({ name: 'Annual renewal', close_date: '2027-02-03' }));
    expect(within(theCard()).getByText('3 Feb 2027')).toBeInTheDocument();
  });

  it('is named by the deal, its organization and its value', () => {
    renderCard(deal({ name: 'Annual renewal', organization_name: 'Northwind Labs', value: 48500 }));
    expect(
      screen.getByRole('button', { name: 'Annual renewal, Northwind Labs, $48,500' }),
    ).toBeInTheDocument();
  });

  describe('lateness', () => {
    it('shows a Late tag on a late deal, and says so in its name', () => {
      renderCard(
        deal({
          name: 'Annual renewal',
          organization_name: 'Northwind Labs',
          value: 1000,
          is_late: true,
        }),
      );
      expect(within(theCard()).getByText('Late')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Annual renewal, Northwind Labs, $1,000, late' }),
      ).toBeInTheDocument();
    });

    it('has no Late tag on a deal that is on time', () => {
      renderCard(deal({ name: 'Annual renewal', is_late: false }));
      expect(within(theCard()).queryByText('Late')).not.toBeInTheDocument();
      expect(theCard().getAttribute('aria-label')).not.toMatch(/late/);
    });
  });

  describe('main contact', () => {
    it.each([
      ['Maya Chen', 'MC'],
      ['Prince', 'P'],
      ['dan whitaker jr', 'DW'],
    ])('shows the initials of %s as %s', (contactName, initials) => {
      renderCard(deal({ name: 'Annual renewal', contact_id: 7, contact_name: contactName }));
      const avatar = within(theCard()).getByLabelText(`Main contact: ${contactName}`);
      expect(avatar).toHaveTextContent(initials);
      expect(avatar).toHaveAttribute('title', contactName);
    });

    it('shows no initials when the deal has no main contact', () => {
      renderCard(deal({ name: 'Annual renewal', contact_id: null, contact_name: null }));
      expect(within(theCard()).queryByLabelText(/Main contact/)).not.toBeInTheDocument();
    });
  });

  describe('opening the deal', () => {
    const renewal = deal({ id: 41, name: 'Annual renewal' });

    it('opens the deal page on a click', async () => {
      const { user } = renderCard(renewal);
      await user.click(theCard());
      expect(await screen.findByText('At /deals/41')).toBeInTheDocument();
    });

    it('opens the deal page on Enter', async () => {
      const { user } = renderCard(renewal);
      theCard().focus();
      await user.keyboard('{Enter}');
      expect(await screen.findByText('At /deals/41')).toBeInTheDocument();
    });

    it('stays on the board when the menu button is pressed', async () => {
      const { user } = renderCard(renewal);
      await user.click(screen.getByRole('button', { name: 'Actions for Annual renewal' }));
      expect(await screen.findByRole('menu')).toBeInTheDocument();
      expect(screen.queryByText(/^At /)).not.toBeInTheDocument();
    });

    it('stays on the board when a menu option is chosen with Enter or a click', async () => {
      const { user, onEdit, onDelete } = renderCard(renewal);
      screen.getByRole('button', { name: 'Actions for Annual renewal' }).focus();
      await user.keyboard('{Enter}');
      (await screen.findByRole('menuitem', { name: 'Edit' })).focus();
      await user.keyboard('{Enter}');
      expect(onEdit).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole('button', { name: 'Actions for Annual renewal' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
      expect(onDelete).toHaveBeenCalledTimes(1);
      expect(screen.queryByText(/^At /)).not.toBeInTheDocument();
    });
  });
});
