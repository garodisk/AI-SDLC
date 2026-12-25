import { render, screen, within } from '@testing-library/react';
import { Target } from 'lucide-react';
import { KpiTile } from './KpiTile';

const COMPARISON = '$12,400 more than last month';

function tile(trend?: 'up' | 'down') {
  render(
    <KpiTile
      label="Revenue won this month"
      value="$48,500"
      sub={COMPARISON}
      icon={Target}
      tint="#D2F8EE"
      ink="#037C5C"
      trend={trend}
    />,
  );
  return screen.getByRole('region', { name: 'Revenue won this month' });
}

describe('KpiTile', () => {
  it('shows its figure and the comparison under its label', () => {
    const region = tile();
    expect(region).toHaveTextContent('Revenue won this month');
    expect(within(region).getByText('$48,500')).toBeInTheDocument();
    expect(within(region).getByText(COMPARISON)).toBeInTheDocument();
  });

  it.each(['up', 'down'] as const)('colours the comparison when the trend is %s', (trend) => {
    tile(trend);
    expect(screen.getByText(COMPARISON)).toHaveClass(trend);
  });

  it('leaves the comparison plain without a trend', () => {
    tile();
    expect(screen.getByText(COMPARISON)).not.toHaveClass('up');
    expect(screen.getByText(COMPARISON)).not.toHaveClass('down');
  });
});
