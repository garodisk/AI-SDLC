// Helpers for testing the pipeline board: a layout for jsdom, and boards with real totals.
import { fireEvent, screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { vi } from 'vitest';
import type { Deal, Stage } from '../api/deals';
import type { Board } from '../api/pipeline';
import { isOpen, STAGE_ORDER, STAGES } from '../lib/stages';

function rect(x: number, y: number, width: number, height: number): DOMRect {
  return {
    x,
    y,
    left: x,
    top: y,
    width,
    height,
    right: x + width,
    bottom: y + height,
    toJSON: () => ({}),
  } as DOMRect;
}

/**
 * jsdom has no layout, and dnd-kit decides where a card is by measuring. So the
 * columns sit side by side, and the cards in each stack from the top. The card
 * that is lifted is drawn where it was lifted from, and stays there while it moves.
 * Undo it with `vi.restoreAllMocks()`.
 */
export function giveLayout() {
  const liftedFrom = new WeakMap<Element, DOMRect>();
  const measure = (element: Element): DOMRect => {
    const column = element.closest('section.col');
    const x = column ? Array.from(column.parentElement!.children).indexOf(column) * 300 : 0;
    if (element.classList.contains('col-cards')) return rect(x, 100, 280, 800);
    if (element.classList.contains('card')) {
      const index = Array.from(element.parentElement!.children).indexOf(element);
      return rect(x, 100 + index * 100, 280, 90);
    }
    return rect(0, 0, 0, 0);
  };
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (!this.classList.contains('overlay')) return measure(this);
    const lifted = document.querySelector('.card.dragging');
    if (!liftedFrom.has(this) && lifted) liftedFrom.set(this, measure(lifted));
    return liftedFrom.get(this) ?? measure(this);
  });
}

const sum = (deals: Deal[], figure: (deal: Deal) => number) =>
  deals.reduce((total, deal) => total + figure(deal), 0);

/**
 * A board with the totals the server works out: each column's count, value and
 * (for open stages) expected revenue, and the figures in the band. Deals that
 * close in `month` ("2026-12") and are won count as won this month.
 */
export function boardWithTotals(deals: Deal[], month = '2026-12'): Board {
  const inStage = (stage: Stage) => deals.filter((deal) => deal.stage === stage);
  const open = deals.filter((deal) => isOpen(deal.stage));
  const wonThisMonth = inStage('won').filter((deal) => deal.close_date.startsWith(month));
  return {
    columns: STAGE_ORDER.map((stage) => {
      const cards = inStage(stage);
      return {
        stage,
        deals: cards,
        count: cards.length,
        value: sum(cards, (deal) => deal.value),
        expected_revenue: isOpen(stage) ? sum(cards, (deal) => deal.expected_revenue) : 0,
      };
    }),
    open_count: open.length,
    open_value: sum(open, (deal) => deal.value),
    expected_revenue: sum(open, (deal) => deal.expected_revenue),
    late_count: open.filter((deal) => deal.is_late).length,
    won_this_month_count: wonThisMonth.length,
    won_this_month_value: sum(wonThisMonth, (deal) => deal.value),
  };
}

const column = (stage: Stage) => screen.getByRole('region', { name: STAGES[stage].label });

/** The names of the cards in the column of `stage`, from the top. */
export const namesIn = (stage: Stage) =>
  within(column(stage))
    .queryAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent);

export const cardNamed = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^${name},`) });

/** Focuses the card and presses Space, which picks it up. */
export async function pickUp(user: UserEvent, name: string) {
  cardNamed(name).focus();
  await user.keyboard(' ');
}

// The board moves a card to another column once a frame, so an arrow key is followed by one.
export const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

export async function arrow(
  user: UserEvent,
  key: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight',
) {
  await user.keyboard(`{${key}}`);
  await nextFrame();
}

const mouse = { pointerId: 1, isPrimary: true };

/** Presses the pointer on a card, at `x` and `y` on the (fake) layout. */
export function pressOn(name: string, x: number, y: number) {
  fireEvent.pointerDown(cardNamed(name), { ...mouse, button: 0, clientX: x, clientY: y });
}

/** Moves the pointer that is held down. The first moves past a few pixels pick the card up. */
export function dragTo(x: number, y: number) {
  fireEvent.pointerMove(document, { ...mouse, clientX: x, clientY: y });
}

export function release(x: number, y: number) {
  fireEvent.pointerUp(document, { ...mouse, clientX: x, clientY: y });
}
