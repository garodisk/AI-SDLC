import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { activity } from '../test/fixtures';
import { failure, fakeApi, renderWithApp } from '../test/render';
import { useTimeZone, ZONES, type Zone } from '../test/timeZone';
import { EditActivityDialog, LogActivityForm } from './LogActivityForm';

const NOW = '2026-12-23T10:30:00';

// The "When" field shows the browser's local time, and the API gets the instant in UTC.
// What each zone shows for, and sends for, the times the zone tests below use.
const IN_ZONE: Record<
  Zone,
  { nowInField: string; typedSent: string; savedInField: string; editedSent: string }
> = {
  // 10:30 UTC | typed 24 Dec 08:15 | saved 20 Dec 09:00 UTC | edited to 21 Dec 07:45
  'America/New_York': {
    nowInField: '2026-12-23T05:30',
    typedSent: '2026-12-24T13:15:00.000Z',
    savedInField: '2026-12-20T04:00',
    editedSent: '2026-12-21T12:45:00.000Z',
  },
  UTC: {
    nowInField: '2026-12-23T10:30',
    typedSent: '2026-12-24T08:15:00.000Z',
    savedInField: '2026-12-20T09:00',
    editedSent: '2026-12-21T07:45:00.000Z',
  },
  'Asia/Tokyo': {
    nowInField: '2026-12-23T19:30',
    typedSent: '2026-12-23T23:15:00.000Z',
    savedInField: '2026-12-20T18:00',
    editedSent: '2026-12-20T22:45:00.000Z',
  },
  'Pacific/Auckland': {
    nowInField: '2026-12-23T23:30',
    typedSent: '2026-12-23T19:15:00.000Z',
    savedInField: '2026-12-20T22:00',
    editedSent: '2026-12-20T18:45:00.000Z',
  },
};

const description = () => screen.getByLabelText(/Description/);
const when = () => screen.getByLabelText(/When/);
const followUp = () => screen.getByLabelText('Follow-up date');
const type = (name: string) => screen.getByRole('radio', { name });
const logButton = () => screen.getByRole('button', { name: 'Log' });

beforeEach(() =>
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: new Date(NOW) }),
);
afterEach(() => vi.useRealTimers());

describe('LogActivityForm', () => {
  function setup(props: { contactId?: number; dealId?: number } = { contactId: 3 }) {
    const calls = fakeApi({
      'POST /api/activities': (body) => ({ ...activity(), ...(body as object) }),
    });
    renderWithApp(<LogActivityForm {...props} />);
    return { calls, user: userEvent.setup() };
  }

  it('starts as a note, happening now, with no follow-up', () => {
    setup();
    expect(type('Note')).toBeChecked();
    expect(type('Call')).not.toBeChecked();
    expect(type('Email')).not.toBeChecked();
    expect(description()).toHaveValue('');
    expect(when()).toHaveValue('2026-12-23T10:30');
    expect(followUp()).toHaveValue('');
  });

  it('chooses one type at a time', async () => {
    const { user } = setup();
    await user.click(type('Email'));
    expect(type('Email')).toBeChecked();
    expect(type('Note')).not.toBeChecked();
    await user.click(type('Call'));
    expect(type('Call')).toBeChecked();
    expect(type('Email')).not.toBeChecked();
  });

  it('logs a call with a follow-up on a contact, says so, and clears the form', async () => {
    const { user, calls } = setup({ contactId: 3 });
    await user.click(type('Call'));
    await user.type(description(), 'Agreed the budget');
    await user.type(followUp(), '2026-12-30');
    await user.click(logButton());

    expect(await screen.findByText('Call logged')).toBeInTheDocument();
    expect(calls).toEqual([
      {
        method: 'POST',
        path: '/api/activities',
        body: {
          type: 'call',
          description: 'Agreed the budget',
          occurred_at: new Date(NOW).toISOString(),
          follow_up_date: '2026-12-30',
          contact_id: 3,
          deal_id: null,
        },
      },
    ]);
    expect(description()).toHaveValue('');
    expect(followUp()).toHaveValue('');
    expect(type('Note')).toBeChecked();
  });

  it('logs against a deal when it is on a deal page', async () => {
    const { user, calls } = setup({ dealId: 12 });
    await user.type(description(), 'Sent the quote');
    await user.click(logButton());

    expect(await screen.findByText('Note logged')).toBeInTheDocument();
    expect(calls[0].body).toMatchObject({
      type: 'note',
      contact_id: null,
      deal_id: 12,
      follow_up_date: null,
    });
  });

  it('logs the moment Log is pressed while "When" has not been changed', async () => {
    const { user, calls } = setup();
    await user.type(description(), 'Left a voicemail');
    vi.setSystemTime(new Date('2026-12-23T10:41:00'));
    await user.click(logButton());

    await screen.findByText('Note logged');
    expect(calls[0].body).toMatchObject({
      occurred_at: new Date('2026-12-23T10:41:00').toISOString(),
    });
  });

  it('keeps "When" at the time the user chose', async () => {
    const { user, calls } = setup();
    await user.type(description(), 'Planned call');
    await user.clear(when());
    await user.type(when(), '2026-12-24T08:15');
    vi.setSystemTime(new Date('2026-12-23T10:41:00'));
    await user.click(logButton());

    await screen.findByText('Note logged');
    expect(calls[0].body).toMatchObject({
      occurred_at: new Date('2026-12-24T08:15').toISOString(),
    });
  });

  it('keeps an untouched "When" up with the clock, and leaves a chosen one alone', async () => {
    const { user } = setup();
    act(() => vi.advanceTimersByTime(60_000));
    expect(when()).toHaveValue('2026-12-23T10:31');

    await user.clear(when());
    await user.type(when(), '2026-12-24T08:15');
    act(() => vi.advanceTimersByTime(60_000));
    expect(when()).toHaveValue('2026-12-24T08:15');
  });

  describe.each(ZONES)('in %s', (zone) => {
    useTimeZone(zone);
    beforeEach(() => vi.setSystemTime(new Date('2026-12-23T10:30:00Z')));
    const expected = IN_ZONE[zone];

    it('shows now in local time, and logs it as the UTC instant', async () => {
      const { user, calls } = setup();
      expect(when()).toHaveValue(expected.nowInField);
      await user.type(description(), 'Left a voicemail');
      await user.click(logButton());

      await screen.findByText('Note logged');
      expect(calls[0].body).toMatchObject({ occurred_at: '2026-12-23T10:30:00.000Z' });
    });

    it('logs a time typed in local time as the UTC instant', async () => {
      const { user, calls } = setup();
      await user.type(description(), 'Planned call');
      await user.clear(when());
      await user.type(when(), '2026-12-24T08:15');
      await user.click(logButton());

      await screen.findByText('Note logged');
      expect(calls[0].body).toMatchObject({ occurred_at: expected.typedSent });
    });
  });

  describe('when something is wrong', () => {
    it('asks for a description, and does not send anything', async () => {
      const { user, calls } = setup();
      await user.click(logButton());

      expect(await screen.findByText('Describe what happened.')).toBeInTheDocument();
      expect(description()).toHaveAttribute('aria-invalid', 'true');
      expect(calls).toEqual([]);
    });

    it('does not accept a description of only spaces', async () => {
      const { user, calls } = setup();
      await user.type(description(), '   ');
      await user.click(logButton());

      expect(await screen.findByText('Describe what happened.')).toBeInTheDocument();
      expect(calls).toEqual([]);
    });

    it('does not accept a description over 2,000 characters', async () => {
      const { user, calls } = setup();
      await user.click(description());
      await user.paste('x'.repeat(2001));
      await user.click(logButton());

      expect(await screen.findByText('Keep it under 2,000 characters.')).toBeInTheDocument();
      expect(calls).toEqual([]);
    });

    it('asks when it happened if "When" is emptied', async () => {
      const { user, calls } = setup();
      await user.type(description(), 'Called Maya');
      await user.clear(when());
      await user.click(logButton());

      expect(await screen.findByText('Enter when it happened.')).toBeInTheDocument();
      expect(calls).toEqual([]);
    });

    it("tells the user the server's message, and keeps what they typed", async () => {
      fakeApi({ 'POST /api/activities': () => failure(422, 'That contact no longer exists.') });
      renderWithApp(<LogActivityForm contactId={3} />);
      const user = userEvent.setup();
      await user.type(description(), 'Called Maya');
      await user.click(logButton());

      expect(await screen.findByText('That contact no longer exists.')).toBeInTheDocument();
      expect(screen.queryByText('Note logged')).not.toBeInTheDocument();
      expect(description()).toHaveValue('Called Maya');
      expect(logButton()).toBeEnabled();
    });
  });

  it('cannot be pressed again while it is logging', async () => {
    let answer!: (saved: object) => void;
    fakeApi({ 'POST /api/activities': () => new Promise((resolve) => (answer = resolve)) });
    renderWithApp(<LogActivityForm contactId={3} />);
    const user = userEvent.setup();
    await user.type(description(), 'Called Maya');
    await user.click(logButton());

    expect(logButton()).toBeDisabled();
    await act(async () => answer(activity()));
    await waitFor(() => expect(logButton()).toBeEnabled());
  });
});

describe('EditActivityDialog', () => {
  const saved = activity({
    id: 5,
    type: 'call',
    description: 'Called about the budget',
    occurred_at: '2026-12-20T09:00:00',
    follow_up_date: '2026-12-30',
  });
  const savedInUtc = { ...saved, occurred_at: '2026-12-20T09:00:30Z' };

  function setup(item = saved) {
    const calls = fakeApi({
      'PUT /api/activities/5': (body) => ({ ...item, ...(body as object) }),
    });
    const onClose = vi.fn();
    renderWithApp(<EditActivityDialog activity={item} onClose={onClose} />);
    return { calls, onClose, user: userEvent.setup() };
  }

  it('starts from the saved activity', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: 'Edit activity' });
    expect(within(dialog).getByRole('radio', { name: 'Call' })).toBeChecked();
    expect(within(dialog).getByLabelText(/Description/)).toHaveValue('Called about the budget');
    expect(within(dialog).getByLabelText(/When/)).toHaveValue('2026-12-20T09:00');
    expect(within(dialog).getByLabelText('Follow-up date')).toHaveValue('2026-12-30');
  });

  it('saves a change to the type and the follow-up, says so, and closes', async () => {
    const { user, calls, onClose } = setup();
    await user.click(type('Email'));
    await user.clear(followUp());
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Activity saved')).toBeInTheDocument();
    expect(onClose).toHaveBeenCalledOnce();
    expect(calls).toEqual([
      {
        method: 'PUT',
        path: '/api/activities/5',
        body: {
          type: 'email',
          description: 'Called about the budget',
          occurred_at: '2026-12-20T09:00:00',
          follow_up_date: null,
        },
      },
    ]);
  });

  it('sends the follow-up date when there is one', async () => {
    const { user, calls } = setup();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toMatchObject({ follow_up_date: '2026-12-30' });
  });

  describe.each(ZONES)('in %s', (zone) => {
    useTimeZone(zone);
    const expected = IN_ZONE[zone];

    it('shows the saved UTC time in local time', () => {
      setup(savedInUtc);
      expect(screen.getByLabelText(/When/)).toHaveValue(expected.savedInField);
    });

    it('sends a changed time as the UTC instant', async () => {
      const { user, calls } = setup(savedInUtc);
      await user.clear(screen.getByLabelText(/When/));
      await user.type(screen.getByLabelText(/When/), '2026-12-21T07:45');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0].body).toMatchObject({ occurred_at: expected.editedSent });
    });

    it('sends the saved instant back as it was when the time is not touched', async () => {
      const { user, calls } = setup(savedInUtc);
      await user.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0].body).toMatchObject({ occurred_at: '2026-12-20T09:00:30Z' });
    });
  });

  it('offers a stage change entry as a note, since only those types can be logged', () => {
    setup(activity({ id: 5, type: 'stage_change', description: 'Moved from New to Qualified' }));
    expect(type('Note')).toBeChecked();
  });

  it("stays open with the server's message when saving fails", async () => {
    fakeApi({ 'PUT /api/activities/5': () => failure(404, "That activity doesn't exist.") });
    const onClose = vi.fn();
    renderWithApp(<EditActivityDialog activity={saved} onClose={onClose} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent("That activity doesn't exist.");
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByText('Activity saved')).not.toBeInTheDocument();
  });

  it('asks for a description, and does not send anything', async () => {
    const { user, calls, onClose } = setup();
    await user.clear(description());
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Describe what happened.')).toBeInTheDocument();
    expect(calls).toEqual([]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on Cancel and on Escape, without saving', async () => {
    const { user, calls, onClose } = setup();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(calls).toEqual([]);
  });
});
