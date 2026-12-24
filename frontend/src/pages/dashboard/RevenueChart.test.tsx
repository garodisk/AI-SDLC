import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { dashboard, giveChartsASize, hoverChart, months, OVER_MARCH } from '../../test/dashboard';
import { renderWithApp } from '../../test/render';
import { monthLabel, RevenueChart } from './RevenueChart';

afterEach(() => vi.restoreAllMocks());

describe('monthLabel', () => {
  it('is the short month name unless told otherwise', () => {
    expect(monthLabel('2026-03')).toBe('Mar');
    expect(monthLabel('2026-12', 'MMMM yyyy')).toBe('December 2026');
  });
});

describe('RevenueChart', () => {
  it('lists every month in words for screen readers', () => {
    renderWithApp(
      <RevenueChart
        months={months([
          [12000, 2, 1],
          [0, 0, 0],
          [40250, 1, 0],
        ])}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Revenue won' })).toBeInTheDocument();
    expect(screen.getByText('Last 12 months, USD')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Revenue won by month. January 2026: $12,000 from 2 deals; February 2026: $0 from 0 deals; March 2026: $40,250 from 1 deal.',
      ),
    ).toBeInTheDocument();
  });

  it('labels the months along the bottom and the money up the side in short form', () => {
    giveChartsASize();
    const { container } = renderWithApp(<RevenueChart months={dashboard().months} />);

    const chart = within(container);
    for (const label of ['Jan', 'Feb', 'Mar', 'Dec'])
      expect(chart.getByText(label)).toBeInTheDocument();
    for (const tick of ['$0', '$15k', '$30k', '$45k', '$60k'])
      expect(chart.getByText(tick)).toBeInTheDocument();
  });

  it('shows a month in full when the mouse is over it, and hides it again when the mouse leaves', async () => {
    giveChartsASize();
    const { container } = renderWithApp(<RevenueChart months={dashboard().months} />);
    expect(screen.queryByText('$40,250')).not.toBeInTheDocument();

    hoverChart(container, OVER_MARCH);
    expect(await screen.findByText('$40,250')).toBeInTheDocument();
    expect(screen.getByText('$40,250').parentElement).toHaveTextContent(
      'March 2026$40,2503 deals won',
    );

    fireEvent.mouseLeave(container.querySelector('.recharts-wrapper')!);
    await waitFor(() => expect(screen.queryByText('$40,250')).not.toBeInTheDocument());
  });
});
