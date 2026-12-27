import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { activity } from '../test/fixtures';
import { failure, fakeApi, renderWithApp } from '../test/render';
import { useTimeZone, ZONES, type Zone } from '../test/timeZone';
import { Timeline } from './Timeline';

const call = activity({
  id: 5,
  type: 'call',
  description: 'Called about the budget',
  occurred_at: '2026-12-20T09:00:00',
});

async function openActions(name: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name }));
  return user;
}

describe('Timeline', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T12:00:00') }));
  afterEach(() => vi.useRealTimers());

  it('says nothing is logged yet when there are no activities', () => {
    renderWithApp(<Timeline activities={[]} />);
    expect(
      screen.getByText('Nothing logged yet. Log a note, call or email above.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Timeline' })).not.toBeInTheDocument();
  });

  it('lists the activities in the order given, with when they happened', () => {
    const email = activity({
      id: 6,
      type: 'email',
      description: 'Sent the proposal',
      occurred_at: '2026-12-23T10:00:00',
    });
    renderWithApp(<Timeline activities={[email, call]} />);

    const entries = within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole('listitem');
    expect(entries).toHaveLength(2);
    expect(entries[0]).toHaveTextContent('Sent the proposal');
    expect(entries[0]).toHaveTextContent('2 hours ago');
    expect(entries[1]).toHaveTextContent('Called about the budget');
    expect(entries[1]).toHaveTextContent('3 days ago');
  });

  it('gives each entry its type, in words', () => {
    renderWithApp(
      <Timeline
        activities={[call, activity({ id: 6, type: 'email', description: 'Sent the proposal' })]}
      />,
    );
    const [callEntry, emailEntry] = screen.getAllByRole('listitem');
    expect(within(callEntry).getByText('Call')).toBeInTheDocument();
    expect(within(emailEntry).getByText('Email')).toBeInTheDocument();
  });

  describe('who added it', () => {
    it('shows each entry\'s author, or "Sample data" when it has none', () => {
      renderWithApp(
        <Timeline
          activities={[
            activity({ id: 6, description: 'Sent the proposal', added_by: 'Maya Chen' }),
            activity({ id: 7, description: 'Called about the budget', added_by: null }),
          ]}
        />,
      );
      const [byMaya, sample] = screen.getAllByRole('listitem');
      expect(within(byMaya).getByText('Maya Chen')).toBeInTheDocument();
      expect(within(sample).getByText('Sample data')).toBeInTheDocument();
    });

    it('shows who moved the stage on a stage change', () => {
      renderWithApp(
        <Timeline
          activities={[
            activity({
              id: 8,
              type: 'stage_change',
              description: 'Moved from Proposal to Negotiation',
              contact_id: null,
              added_by: 'Dan Whitaker',
            }),
          ]}
        />,
      );
      expect(screen.getByRole('listitem')).toHaveTextContent('Dan Whitaker');
    });

    it('tells a screen reader that it is who added the entry', () => {
      renderWithApp(<Timeline activities={[activity({ added_by: 'Maya Chen' })]} />);
      expect(screen.getByRole('listitem')).toHaveTextContent('Added by Maya Chen');
    });

    it('shows the author next to the time, before the follow-up', () => {
      renderWithApp(
        <Timeline
          activities={[activity({ added_by: 'Maya Chen', follow_up_date: '2026-12-30' })]}
        />,
      );
      const text = screen.getByRole('listitem').textContent ?? '';
      expect(text.indexOf('Maya Chen')).toBeLessThan(text.indexOf('Follow up'));
    });
  });

  describe('times from the API, which are in UTC', () => {
    it('says how long ago a UTC time was, and keeps the exact time for the page', () => {
      vi.setSystemTime(new Date('2026-12-26T15:10:00Z'));
      renderWithApp(<Timeline activities={[activity({ occurred_at: '2026-12-26T15:05:00Z' })]} />);
      expect(screen.getByText('5 minutes ago')).toHaveAttribute('datetime', '2026-12-26T15:05:00Z');
    });

    // 23:30 UTC on the 26th is already the 27th in Tokyo and Auckland.
    const DELETE_DAY: Record<Zone, string> = {
      'America/New_York': '26 December',
      UTC: '26 December',
      'Asia/Tokyo': '27 December',
      'Pacific/Auckland': '27 December',
    };

    describe.each(ZONES)('in %s', (zone) => {
      useTimeZone(zone);

      it("names the day in the browser's zone when asking to delete", async () => {
        fakeApi({});
        renderWithApp(
          <Timeline activities={[activity({ id: 5, occurred_at: '2026-12-26T23:30:00Z' })]} />,
        );
        const user = await openActions('Actions for call: Called about the budget');
        await user.click(screen.getByRole('menuitem', { name: 'Delete' }));

        expect(
          await screen.findByText(`Delete this call from ${DELETE_DAY[zone]}?`),
        ).toBeInTheDocument();
      });
    });
  });

  describe('deal entries', () => {
    const onDeal = activity({
      id: 7,
      deal_id: 12,
      deal_name: 'Analytics rollout',
      description: 'Sent the quote',
    });

    it("labels an entry with its deal, linked, on a contact's timeline", () => {
      renderWithApp(<Timeline activities={[onDeal]} showDeals />);
      expect(screen.getByRole('link', { name: 'Analytics rollout' })).toHaveAttribute(
        'href',
        '/deals/12',
      );
    });

    it("does not repeat the deal on the deal's own timeline", () => {
      renderWithApp(<Timeline activities={[onDeal]} />);
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it("does not label an entry that isn't on a deal", () => {
      renderWithApp(<Timeline activities={[call]} showDeals />);
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });
  });

  describe('stage changes', () => {
    const moved = activity({
      id: 8,
      type: 'stage_change',
      description: 'Moved from Proposal to Negotiation',
      contact_id: null,
    });

    it('are shown, but cannot be edited or deleted', () => {
      renderWithApp(<Timeline activities={[moved]} />);
      expect(screen.getByText('Moved from Proposal to Negotiation')).toBeInTheDocument();
      expect(screen.getByText('Stage change')).toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('sit beside entries that can', () => {
      renderWithApp(<Timeline activities={[moved, call]} />);
      expect(screen.getAllByRole('button', { name: /^Actions for/ })).toHaveLength(1);
    });
  });

  describe('follow-ups', () => {
    it('show their date and an unticked checkbox', () => {
      renderWithApp(<Timeline activities={[activity({ id: 9, follow_up_date: '2026-12-30' })]} />);
      expect(screen.getByText('Follow up 30 Dec')).toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: 'Follow-up on 30 Dec done' })).not.toBeChecked();
      expect(screen.queryByText(/Overdue/)).not.toBeInTheDocument();
    });

    it('are not overdue on the day they are due', () => {
      renderWithApp(<Timeline activities={[activity({ id: 9, follow_up_date: '2026-12-23' })]} />);
      expect(screen.getByText('Follow up 23 Dec')).toBeInTheDocument();
      expect(screen.queryByText(/Overdue/)).not.toBeInTheDocument();
    });

    it('say Overdue once their date has passed', () => {
      renderWithApp(<Timeline activities={[activity({ id: 9, follow_up_date: '2026-12-22' })]} />);
      expect(screen.getByText('Follow up 22 Dec · Overdue')).toBeInTheDocument();
    });

    it('say Done, not Overdue, when ticked, even after their date', () => {
      renderWithApp(
        <Timeline activities={[activity({ id: 9, follow_up_date: '2026-12-22', done: true })]} />,
      );
      expect(screen.getByText('Follow up 22 Dec · Done')).toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: 'Follow-up on 22 Dec done' })).toBeChecked();
    });

    it('are left out of entries that have none', () => {
      renderWithApp(<Timeline activities={[call]} />);
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
      expect(screen.queryByText(/Follow up/)).not.toBeInTheDocument();
    });

    it('can be ticked, which marks them done', async () => {
      const item = activity({ id: 9, follow_up_date: '2026-12-30' });
      const calls = fakeApi({
        'POST /api/activities/9/done': (body) => ({ ...item, ...(body as object) }),
      });
      renderWithApp(<Timeline activities={[item]} />);
      const user = userEvent.setup();

      await user.click(screen.getByRole('checkbox', { name: 'Follow-up on 30 Dec done' }));

      await waitFor(() =>
        expect(calls).toEqual([
          { method: 'POST', path: '/api/activities/9/done', body: { done: true } },
        ]),
      );
    });

    it('can be unticked, which marks them not done', async () => {
      const item = activity({ id: 9, follow_up_date: '2026-12-30', done: true });
      const calls = fakeApi({
        'POST /api/activities/9/done': (body) => ({ ...item, ...(body as object) }),
      });
      renderWithApp(<Timeline activities={[item]} />);
      const user = userEvent.setup();

      await user.click(screen.getByRole('checkbox', { name: 'Follow-up on 30 Dec done' }));

      await waitFor(() => expect(calls[0].body).toEqual({ done: false }));
    });

    it('say so when ticking fails', async () => {
      const item = activity({ id: 9, follow_up_date: '2026-12-30' });
      fakeApi({ 'POST /api/activities/9/done': () => failure(500, 'The server had a problem.') });
      renderWithApp(<Timeline activities={[item]} />);
      const user = userEvent.setup();

      await user.click(screen.getByRole('checkbox', { name: 'Follow-up on 30 Dec done' }));

      expect(await screen.findByText('The server had a problem.')).toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: 'Follow-up on 30 Dec done' })).not.toBeChecked();
    });
  });

  describe('editing', () => {
    const actions = 'Actions for call: Called about the budget';

    it('opens a dialog with the saved activity, from the ⋯ menu', async () => {
      fakeApi({});
      renderWithApp(<Timeline activities={[{ ...call, follow_up_date: '2026-12-30' }]} />);
      const user = await openActions(actions);
      await user.click(screen.getByRole('menuitem', { name: 'Edit' }));

      const dialog = await screen.findByRole('dialog', { name: 'Edit activity' });
      expect(within(dialog).getByRole('radio', { name: 'Call' })).toBeChecked();
      expect(within(dialog).getByLabelText(/Description/)).toHaveValue('Called about the budget');
      expect(within(dialog).getByLabelText(/When/)).toHaveValue('2026-12-20T09:00');
      expect(within(dialog).getByLabelText('Follow-up date')).toHaveValue('2026-12-30');
    });

    it('saves the change, says so, and closes', async () => {
      const calls = fakeApi({
        'PUT /api/activities/5': (body) => ({ ...call, ...(body as object) }),
      });
      renderWithApp(<Timeline activities={[call]} />);
      const user = await openActions(actions);
      await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
      const description = await screen.findByLabelText(/Description/);

      await user.clear(description);
      await user.type(description, 'Called about the new budget');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('Activity saved')).toBeInTheDocument();
      expect(screen.queryByRole('dialog', { name: 'Edit activity' })).not.toBeInTheDocument();
      expect(calls).toEqual([
        {
          method: 'PUT',
          path: '/api/activities/5',
          body: {
            type: 'call',
            description: 'Called about the new budget',
            occurred_at: call.occurred_at,
            follow_up_date: null,
          },
        },
      ]);
    });

    it('gives focus back to the ⋯ button when the dialog is cancelled', async () => {
      fakeApi({});
      renderWithApp(<Timeline activities={[call]} />);
      const user = await openActions(actions);
      await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
      await user.click(await screen.findByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: actions })).toHaveFocus();
    });

    it('starts again from the saved activity each time it is opened', async () => {
      fakeApi({});
      renderWithApp(<Timeline activities={[call]} />);
      const user = await openActions(actions);
      await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
      await user.type(await screen.findByLabelText(/Description/), ' and more');
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      await user.click(screen.getByRole('button', { name: actions }));
      await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
      expect(await screen.findByLabelText(/Description/)).toHaveValue('Called about the budget');
    });
  });

  describe('deleting', () => {
    const actions = 'Actions for call: Called about the budget';

    it('asks first, naming the kind and the day', async () => {
      const calls = fakeApi({});
      renderWithApp(<Timeline activities={[call]} />);
      const user = await openActions(actions);
      await user.click(screen.getByRole('menuitem', { name: 'Delete' }));

      expect(await screen.findByText('Delete this call from 20 December?')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(calls).toEqual([]);
    });

    it('deletes when confirmed, says so, and closes', async () => {
      const calls = fakeApi({ 'DELETE /api/activities/5': () => undefined });
      renderWithApp(<Timeline activities={[call]} />);
      const user = await openActions(actions);
      await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
      await user.click(await screen.findByRole('button', { name: 'Delete' }));

      expect(await screen.findByText('Activity deleted')).toBeInTheDocument();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(calls).toEqual([{ method: 'DELETE', path: '/api/activities/5', body: undefined }]);
    });

    it('stays open with the error when the server refuses', async () => {
      fakeApi({ 'DELETE /api/activities/5': () => failure(500, 'The server had a problem.') });
      renderWithApp(<Timeline activities={[call]} />);
      const user = await openActions(actions);
      await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
      await user.click(await screen.findByRole('button', { name: 'Delete' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('The server had a problem.');
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
      expect(screen.queryByText('Activity deleted')).not.toBeInTheDocument();
    });
  });
});
