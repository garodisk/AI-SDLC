import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { activity } from '../../test/fixtures';
import { freezeToday } from '../../test/dashboard';
import { renderWithApp } from '../../test/render';
import { RecentActivity } from './RecentActivity';

beforeEach(freezeToday);
afterEach(() => vi.useRealTimers());

describe('RecentActivity', () => {
  it("shows each activity's type, description, what it is for and when it happened", () => {
    renderWithApp(
      <RecentActivity
        activities={[
          activity({
            id: 1,
            type: 'stage_change',
            description: 'Moved from Proposal to Negotiation',
            deal_id: 4,
            deal_name: 'Annual licence',
            occurred_at: '2026-12-23T08:00:00',
          }),
          activity({
            id: 2,
            type: 'email',
            description: 'Sent the pricing options',
            contact_id: 7,
            contact_name: 'Dan Whitaker',
            occurred_at: '2026-12-22T15:30:00',
          }),
          activity({
            id: 3,
            type: 'note',
            description: 'Met at the trade show',
            occurred_at: '2026-12-10T09:00:00',
          }),
          activity({
            id: 4,
            type: 'call',
            description: 'Intro call',
            occurred_at: '2025-11-03T09:00:00',
          }),
        ]}
      />,
    );

    const items = within(screen.getByRole('list', { name: 'Recent activity' })).getAllByRole(
      'listitem',
    );
    expect(items).toHaveLength(4);

    const [stageChange, email, note, call] = items;
    expect(within(stageChange).getByText('Stage change')).toBeInTheDocument();
    expect(within(stageChange).getByText('Moved from Proposal to Negotiation')).toBeInTheDocument();
    expect(within(stageChange).getByRole('link', { name: 'Annual licence' })).toHaveAttribute(
      'href',
      '/deals/4',
    );
    expect(within(stageChange).getByText('2 hours ago')).toHaveAttribute(
      'datetime',
      '2026-12-23T08:00:00',
    );

    expect(within(email).getByText('Email')).toBeInTheDocument();
    expect(within(email).getByRole('link', { name: 'Dan Whitaker' })).toHaveAttribute(
      'href',
      '/contacts/7',
    );
    expect(within(email).getByText('Yesterday')).toBeInTheDocument();

    expect(within(note).getByText('Note')).toBeInTheDocument();
    expect(within(note).getByText('10 Dec')).toBeInTheDocument();

    expect(within(call).getByText('Call')).toBeInTheDocument();
    expect(within(call).getByText('3 Nov 2025')).toBeInTheDocument();
  });

  it('links to all deals', () => {
    renderWithApp(<RecentActivity activities={[activity()]} />);
    expect(screen.getByRole('link', { name: 'All deals' })).toHaveAttribute('href', '/deals');
  });

  it('says when nothing is logged yet', () => {
    renderWithApp(<RecentActivity activities={[]} />);
    expect(screen.getByText('Nothing logged yet.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Recent activity' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All deals' })).toBeInTheDocument();
  });
});
