import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { activity } from '../../test/fixtures';
import { fakeApi, renderWithApp } from '../../test/render';
import { FollowUps } from './FollowUps';

describe('FollowUps', () => {
  it('ticking marks it done straight away, and Undo brings it back', async () => {
    const item = activity({ id: 5, description: 'Send revised proposal', follow_up_date: '2026-12-22' });
    const calls = fakeApi({ 'POST /api/activities/5/done': (body) => ({ ...item, ...(body as object) }) });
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

  it('says when nothing is due', () => {
    renderWithApp(<FollowUps followUps={[]} today="2026-12-23" />);
    expect(screen.getByText('No follow-ups due in the next 7 days.')).toBeInTheDocument();
  });
});
