import { board, deal } from '../test/fixtures';
import { applyMove } from './board';

const today = '2026-12-23';
const ids = (b: ReturnType<typeof board>, stage: string) =>
  b.columns.find((c) => c.stage === stage)!.deals.map((d) => d.name);

describe('applyMove', () => {
  const a = deal({ name: 'a', stage: 'new', value: 10000 });
  const b = deal({ name: 'b', stage: 'new', value: 20000 });
  const c = deal({
    name: 'c',
    stage: 'new',
    value: 30000,
    close_date: '2026-12-01',
    is_late: true,
  });
  const d = deal({ name: 'd', stage: 'qualified', value: 40000 });
  const start = board([a, b, c, d]);

  it('moves within a column', () => {
    const after = applyMove(start, a.id, 'new', 2, today);
    expect(ids(after, 'new')).toEqual(['b', 'c', 'a']);
    expect(after.columns[0].deals.map((x) => x.position)).toEqual([0, 1, 2]);
  });

  it('keeps an index inside the column', () => {
    expect(ids(applyMove(start, d.id, 'new', -1, today), 'new')).toEqual(['d', 'a', 'b', 'c']);
    expect(ids(applyMove(start, d.id, 'new', 99, today), 'new')).toEqual(['a', 'b', 'c', 'd']);
  });

  it('moves across columns, with the new stage probability', () => {
    const after = applyMove(start, b.id, 'qualified', 0, today);
    expect(ids(after, 'new')).toEqual(['a', 'c']);
    expect(ids(after, 'qualified')).toEqual(['b', 'd']);
    const moved = after.columns[1].deals[0];
    expect(moved.probability).toBe(25);
    expect(moved.expected_revenue).toBe(5000);
  });

  it('redoes column and board totals', () => {
    const after = applyMove(start, b.id, 'qualified', 5, today);
    expect(after.columns[0]).toMatchObject({ count: 2, value: 40000, expected_revenue: 4000 });
    expect(after.columns[1]).toMatchObject({ count: 2, value: 60000, expected_revenue: 15000 });
    expect(after).toMatchObject({
      open_count: 4,
      open_value: 100000,
      expected_revenue: 19000,
      late_count: 1,
    });
  });

  it('drops a move to Won out of expected revenue, sets today as the close date and counts it as won this month', () => {
    const after = applyMove(start, c.id, 'won', 0, today);
    const won = after.columns.find((col) => col.stage === 'won')!;
    expect(won.deals[0]).toMatchObject({
      name: 'c',
      probability: 100,
      close_date: today,
      is_late: false,
    });
    expect(won.expected_revenue).toBe(0);
    expect(after).toMatchObject({
      open_count: 3,
      open_value: 70000,
      expected_revenue: 13000,
      late_count: 0,
      won_this_month_count: 1,
      won_this_month_value: 30000,
    });
  });

  it('leaves the board alone for an unknown deal', () => {
    expect(applyMove(start, 9999, 'won', 0, today)).toBe(start);
  });
});
