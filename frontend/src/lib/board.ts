// The optimistic pipeline move: redraw the board straight away, the way the
// server will, before the server answers.
import type { Deal, Stage } from '../api/deals';
import type { Board, Column } from '../api/pipeline';
import { isLate, isOpen, USUAL_PROBABILITY } from './stages';

export function applyMove(
  board: Board,
  dealId: number,
  stage: Stage,
  index: number,
  today: string,
): Board {
  const from = board.columns.find((column) => column.deals.some((deal) => deal.id === dealId));
  if (!from) return board;
  const original = from.deals.find((deal) => deal.id === dealId)!;
  const moved = original.stage === stage ? original : withStage(original, stage, today);

  const columns = board.columns.map((column) => {
    let deals = column.deals.filter((deal) => deal.id !== dealId);
    if (column.stage === stage) {
      deals = [...deals];
      deals.splice(Math.max(0, Math.min(index, deals.length)), 0, moved);
    }
    return column === from || column.stage === stage ? withTotals({ ...column, deals }) : column;
  });
  return withBoardTotals(board, columns, today);
}

function withStage(deal: Deal, stage: Stage, today: string): Deal {
  const probability = USUAL_PROBABILITY[stage];
  const closeDate = stage === 'won' || stage === 'lost' ? today : deal.close_date;
  return {
    ...deal,
    stage,
    probability,
    close_date: closeDate,
    expected_revenue: (deal.value * probability) / 100,
    is_late: isLate(stage, closeDate, today),
  };
}

function withTotals(column: Column): Column {
  const deals = column.deals.map((deal, position) => ({ ...deal, position }));
  return {
    ...column,
    deals,
    count: deals.length,
    value: deals.reduce((sum, deal) => sum + deal.value, 0),
    expected_revenue: isOpen(column.stage)
      ? deals.reduce((sum, deal) => sum + deal.expected_revenue, 0)
      : 0,
  };
}

function withBoardTotals(board: Board, columns: Column[], today: string): Board {
  const open = columns.filter((column) => isOpen(column.stage)).flatMap((column) => column.deals);
  const month = today.slice(0, 7);
  const wonThisMonth = columns
    .filter((column) => column.stage === 'won')
    .flatMap((column) => column.deals)
    .filter((deal) => deal.close_date.slice(0, 7) === month);
  return {
    ...board,
    columns,
    open_count: open.length,
    open_value: open.reduce((sum, deal) => sum + deal.value, 0),
    expected_revenue: open.reduce((sum, deal) => sum + deal.expected_revenue, 0),
    late_count: open.filter((deal) => deal.is_late).length,
    won_this_month_count: wonThisMonth.length,
    won_this_month_value: wonThisMonth.reduce((sum, deal) => sum + deal.value, 0),
  };
}
