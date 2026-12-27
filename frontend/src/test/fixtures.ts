// Small builders for test data, shaped like the API's responses.
import type { Activity } from '../api/activities';
import type { Deal, Stage } from '../api/deals';
import type { Board } from '../api/pipeline';
import { STAGE_ORDER, USUAL_PROBABILITY } from '../lib/stages';

let nextId = 1;

export function deal(fields: Partial<Deal> = {}): Deal {
  const stage = fields.stage ?? 'new';
  const value = fields.value ?? 10000;
  const probability = fields.probability ?? USUAL_PROBABILITY[stage];
  return {
    id: nextId++,
    name: 'A deal',
    organization_id: 1,
    organization_name: 'Northwind Labs',
    contact_id: null,
    contact_name: null,
    stage,
    value,
    probability,
    expected_revenue: (value * probability) / 100,
    close_date: '2027-01-31',
    position: 0,
    is_late: false,
    added_by: null,
    changed_by: null,
    created_at: '2026-12-01T09:00:00',
    updated_at: '2026-12-01T09:00:00',
    ...fields,
  };
}

export function activity(fields: Partial<Activity> = {}): Activity {
  return {
    id: nextId++,
    type: 'call',
    contact_id: 1,
    contact_name: 'Maya Chen',
    deal_id: null,
    deal_name: null,
    description: 'Called about the budget',
    occurred_at: '2026-12-20T09:00:00',
    follow_up_date: null,
    done: false,
    is_overdue: false,
    added_by: null,
    changed_by: null,
    created_at: '2026-12-20T09:00:00',
    updated_at: '2026-12-20T09:00:00',
    ...fields,
  };
}

/** A board with the given deals, in the order given, and zeroed totals (applyMove redoes them). */
export function board(deals: Deal[]): Board {
  return {
    columns: STAGE_ORDER.map((stage: Stage) => {
      const cards = deals.filter((d) => d.stage === stage);
      return { stage, deals: cards, count: cards.length, value: 0, expected_revenue: 0 };
    }),
    open_count: 0,
    open_value: 0,
    expected_revenue: 0,
    late_count: 0,
    won_this_month_count: 0,
    won_this_month_value: 0,
  };
}
