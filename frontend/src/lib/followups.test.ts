import { activity } from '../test/fixtures';
import { groupFollowUps } from './followups';

describe('groupFollowUps', () => {
  const today = '2026-12-23';
  const item = (description: string, follow_up_date: string | null, done = false) =>
    activity({ description, follow_up_date, done });

  it('groups into Overdue, Today and Next 7 days at the edges', () => {
    const groups = groupFollowUps(
      [
        item('Day 7', '2026-12-30'),
        item('Yesterday', '2026-12-22'),
        item('Today', '2026-12-23'),
        item('Day 8', '2026-12-31'),
        item('Long overdue', '2026-11-01'),
        item('Tomorrow', '2026-12-24'),
      ],
      today,
    );
    expect(groups.map((g) => [g.label, g.items.map((a) => a.description)])).toEqual([
      ['Overdue', ['Long overdue', 'Yesterday']],
      ['Today', ['Today']],
      ['Next 7 days', ['Tomorrow', 'Day 7']],
    ]);
  });

  it('leaves out done ones and ones without a follow-up', () => {
    const groups = groupFollowUps([item('Done', '2026-12-22', true), item('No date', null)], today);
    expect(groups).toEqual([]);
  });

  it('leaves out empty groups', () => {
    expect(groupFollowUps([item('Today', today)], today).map((g) => g.key)).toEqual(['today']);
  });
});
