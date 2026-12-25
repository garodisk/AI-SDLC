import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { dashboard, giveChartsASize, hoverChart, months, OVER_MARCH } from '../../test/dashboard';
import { renderWithApp } from '../../test/render';
import { WonLostChart } from './WonLostChart';

afterEach(() => vi.restoreAllMocks());

describe('WonLostChart', () => {
  it('lists every month in words for screen readers', () => {
    renderWithApp(
      <WonLostChart
        months={months([
          [12000, 2, 1],
          [0, 0, 0],
          [40250, 3, 1],
        ])}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Deals won and lost' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Deals won and lost by month. January 2026: 2 won, 1 lost; February 2026: 0 won, 0 lost; March 2026: 3 won, 1 lost.',
      ),
    ).toBeInTheDocument();
  });

  it('has a legend for the two kinds of bar', () => {
    renderWithApp(<WonLostChart months={dashboard().months} />);
    expect(screen.getByText('Won')).toBeInTheDocument();
    expect(screen.getByText('Lost')).toBeInTheDocument();
  });

  it('labels the months along the bottom and counts up the side in whole numbers', () => {
    giveChartsASize();
    const { container } = renderWithApp(<WonLostChart months={dashboard().months} />);

    const chart = within(container);
    for (const label of ['Jan', 'Feb', 'Mar', 'Dec'])
      expect(chart.getByText(label)).toBeInTheDocument();
    const counts = chart.getAllByText(/^[\d.]+$/).map((tick) => tick.textContent ?? '');
    expect(counts).toEqual(expect.arrayContaining(['0', '1', '2', '3']));
    expect(counts.filter((count) => count.includes('.'))).toEqual([]);
  });

  it('shows a month in full when the mouse is over it, and hides it again when the mouse leaves', async () => {
    giveChartsASize();
    const { container } = renderWithApp(<WonLostChart months={dashboard().months} />);
    expect(screen.queryByText('3 won, 1 lost', { selector: 'b' })).not.toBeInTheDocument();

    hoverChart(container, OVER_MARCH);
    expect(await screen.findByText('3 won, 1 lost', { selector: 'b' })).toBeInTheDocument();
    expect(screen.getByText('3 won, 1 lost', { selector: 'b' }).parentElement).toHaveTextContent(
      'March 20263 won, 1 lost',
    );

    fireEvent.mouseLeave(container.querySelector('.recharts-wrapper')!);
    await waitFor(() =>
      expect(screen.queryByText('3 won, 1 lost', { selector: 'b' })).not.toBeInTheDocument(),
    );
  });
});
