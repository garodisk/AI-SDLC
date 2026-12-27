// Test data and browser stand-ins for the dashboard and its charts.
import { fireEvent } from '@testing-library/react';
import { vi } from 'vitest';
import type { Dashboard } from '../api/dashboard';
import type { Deal } from '../api/deals';
import { activity, deal } from './fixtures';

/** The day the dashboard tests pretend it is. */
export const TODAY = '2026-12-23';
export const NOW = new Date('2026-12-23T10:00:00');

/** Freezes the clock at NOW. Timers still run, so waiting and typing work as usual. */
export function freezeToday() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
}

type Month = Dashboard['months'][number];

/** 2026-01 to 2026-12, with the figures given for each month as [revenue, won, lost]. */
export function months(figures: [number, number, number][]): Month[] {
  return figures.map(([revenue, won_count, lost_count], index) => ({
    month: `2026-${String(index + 1).padStart(2, '0')}`,
    revenue,
    won_count,
    lost_count,
  }));
}

const YEAR_OF_MONTHS = months([
  [12000, 2, 1],
  [0, 0, 0],
  [40250, 3, 1],
  [18000, 1, 0],
  [25500, 2, 1],
  [9000, 1, 0],
  [31000, 2, 0],
  [0, 0, 1],
  [22000, 1, 0],
  [15750, 1, 1],
  [36100, 2, 0],
  [48500, 3, 1],
]);

/** A dashboard as the API sends it: a healthy pipeline, a quiet February, two follow-ups. */
export function dashboard(fields: Partial<Dashboard> = {}): Dashboard {
  return {
    today: TODAY,
    headline: {
      revenue_this_month: 48500,
      revenue_last_month: 36100,
      open_count: 7,
      open_value: 210000,
      late_count: 2,
      expected_revenue: 82250,
      won_count: 8,
      lost_count: 4,
      win_rate: 8 / 12,
    },
    months: YEAR_OF_MONTHS,
    by_stage: [
      { stage: 'new', count: 3, value: 60000, expected_revenue: 6000 },
      { stage: 'qualified', count: 2, value: 50000, expected_revenue: 12500 },
      { stage: 'proposal', count: 1, value: 45000, expected_revenue: 22500 },
      { stage: 'negotiation', count: 1, value: 55000, expected_revenue: 41250 },
    ],
    funnel: [
      { stage: 'new', count: 20, value: 400000 },
      { stage: 'qualified', count: 14, value: 300000 },
      { stage: 'proposal', count: 10, value: 200000 },
      { stage: 'negotiation', count: 8, value: 120000 },
      { stage: 'won', count: 8, value: 100000 },
    ],
    follow_ups: [
      activity({
        id: 101,
        description: 'Send revised proposal',
        follow_up_date: '2026-12-22',
        contact_id: 1,
        contact_name: 'Maya Chen',
      }),
      activity({
        id: 102,
        description: 'Confirm the start date',
        follow_up_date: TODAY,
        deal_id: 4,
        deal_name: 'Annual licence',
      }),
    ],
    recent_activity: [
      activity({
        id: 201,
        type: 'stage_change',
        description: 'Moved from Proposal to Negotiation',
        deal_id: 4,
        deal_name: 'Annual licence',
        occurred_at: '2026-12-23T08:00:00',
      }),
      activity({
        id: 202,
        type: 'email',
        description: 'Sent the pricing options',
        contact_id: 7,
        contact_name: 'Dan Whitaker',
        occurred_at: '2026-12-22T15:30:00',
      }),
    ],
    ...fields,
  };
}

/** The organizations and contacts the New deal form loads when it opens. */
export const FORM_LISTS = {
  'GET /api/organizations': () => [
    {
      id: 1,
      name: 'Northwind Labs',
      website: null,
      industry: null,
      notes: null,
      contact_count: 0,
      open_deal_count: 0,
      open_value: 0,
      added_by: null,
      changed_by: null,
      created_at: '',
      updated_at: '',
    },
  ],
  'GET /api/contacts': () => [],
};

/** What the server answers when a deal is saved. */
export function savedDeal(body: unknown) {
  return { ...deal(body as Partial<Deal>), timeline: [] };
}

/**
 * Recharts draws nothing until its container has a size, and jsdom does no layout.
 * Gives every element a size, so the charts draw their axes. Undo it with vi.restoreAllMocks().
 */
export function giveChartsASize(width = 800, height = 280) {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(width);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(height);
}

/** How far along an 800 pixel wide chart March is: over its mark in the revenue chart, and its pair of bars in the won and lost chart. */
export const OVER_MARCH = 190;

/** Moves the mouse over the chart, `fromLeft` pixels along it. Recharts shows the tooltip a frame later, so wait for it. */
export function hoverChart(container: HTMLElement, fromLeft: number) {
  const chart = container.querySelector('.recharts-wrapper');
  if (!chart) throw new Error('The chart has not been drawn; call giveChartsASize() first.');
  fireEvent.mouseMove(chart, { clientX: fromLeft, clientY: 100 });
}
