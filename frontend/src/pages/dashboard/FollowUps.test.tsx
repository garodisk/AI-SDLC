import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { activity } from '../../test/fixtures';
import { failure, fakeApi, renderWithApp } from '../../test/render';
import { FollowUps } from './FollowUps';

describe('FollowUps', () => {
  it('ticking marks it done straight away, and Undo brings it back', async () => {
    const item = activity({
      id: 5,
      description: 'Send revised proposal',
      follow_up_date: '2026-12-22',
    });
    const calls = fakeApi({
      'POST /api/activities/5/done': (body) => ({ ...item, ...(body as object) }),
    });
    renderWithApp(<FollowUps followUps={[item]} today="2026-12-23" />);
    const user = userEvent.setup();

    expect(screen.getByText('Overdue')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Mark done: Send revised proposal' }));
    expect(screen.queryByText('Send revised proposal')).not.toBeInTheDocument();
    expect(screen.getByText('No follow-ups due in the next 7 days.')).toBeInTheDocument();

    const undo = await screen.findByRole('button', { name: 'Undo' });
    await act(() => user.click(undo));
    await waitFor(() => expect(screen.getByText('Send revised proposal')).toBeInTheDocument());
    expect(calls.map((c) => c.body)).toEqual([{ done: true }, { done: false }]);
  });

  it('ticking two quickly keeps Undo for both, and a failed one comes back with its error', async () => {
    const first = activity({ id: 6, description: 'Call Maya', follow_up_date: '2026-12-23' });
    const second = activity({ id: 7, description: 'Email Tom', follow_up_date: '2026-12-23' });
    let answerFirst!: (answer: Response) => void;
    fakeApi({
      'POST /api/activities/6/done': () =>
        new Promise<Response>((resolve) => (answerFirst = resolve)),
      'POST /api/activities/7/done': (body) => ({ ...second, ...(body as object) }),
    });
    renderWithApp(<FollowUps followUps={[first, second]} today="2026-12-23" />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('checkbox', { name: 'Mark done: Call Maya' }));
    await user.click(screen.getByRole('checkbox', { name: 'Mark done: Email Tom' }));
    expect(await screen.findByText('Marked done: Email Tom')).toBeInTheDocument();

    await act(async () => answerFirst(failure(500, 'The server had a problem.')));
    expect(await screen.findByText('The server had a problem.')).toBeInTheDocument();
    expect(screen.getByText('Call Maya')).toBeInTheDocument();
    expect(screen.queryByText('Email Tom')).not.toBeInTheDocument();
  });

  it('says when Undo fails', async () => {
    const item = activity({
      id: 8,
      description: 'Send the contract',
      follow_up_date: '2026-12-23',
    });
    fakeApi({
      'POST /api/activities/8/done': (body) =>
        (body as { done: boolean }).done
          ? { ...item, done: true }
          : failure(500, 'The server had a problem.'),
    });
    renderWithApp(<FollowUps followUps={[item]} today="2026-12-23" />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('checkbox', { name: 'Mark done: Send the contract' }));
    await act(async () => user.click(await screen.findByRole('button', { name: 'Undo' })));
    expect(await screen.findByText("Couldn't undo: The server had a problem.")).toBeInTheDocument();
    expect(screen.queryByText('Send the contract')).not.toBeInTheDocument();
  });

  it('says when nothing is due', () => {
    renderWithApp(<FollowUps followUps={[]} today="2026-12-23" />);
    expect(screen.getByText('No follow-ups due in the next 7 days.')).toBeInTheDocument();
  });
});
