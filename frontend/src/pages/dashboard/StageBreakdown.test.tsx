import { screen, within } from '@testing-library/react';
import { dashboard } from '../../test/dashboard';
import { renderWithApp } from '../../test/render';
import { StageBreakdown } from './StageBreakdown';

describe('StageBreakdown', () => {
  it("lists each open stage's value, deal count and expected revenue, and the expected total", () => {
    renderWithApp(<StageBreakdown stages={dashboard().by_stage} expected={82250} />);

    const panel = screen.getByRole('region', { name: 'Open pipeline by stage' });
    expect(within(panel).getByText('7 deals')).toBeInTheDocument();
    const rows = within(panel)
      .getAllByRole('term')
      .map((term) => term.parentElement?.textContent);
    expect(rows).toEqual([
      'New$60,0003 deals · $6,000 expected',
      'Qualified$50,0002 deals · $12,500 expected',
      'Proposal$45,0001 deal · $22,500 expected',
      'Negotiation$55,0001 deal · $41,250 expected',
    ]);
    expect(within(panel).getByText('Expected revenue').nextElementSibling).toHaveTextContent(
      '$82,250',
    );
  });

  it('counts a single open deal in the singular', () => {
    renderWithApp(
      <StageBreakdown
        stages={[{ stage: 'proposal', count: 1, value: 45000, expected_revenue: 22500 }]}
        expected={22500}
      />,
    );
    expect(screen.getByText('1 deal', { selector: '.hint' })).toBeInTheDocument();
  });

  it('shows a segment in the bar only for stages with value', () => {
    const { container } = renderWithApp(
      <StageBreakdown
        stages={[
          { stage: 'new', count: 2, value: 30000, expected_revenue: 3000 },
          { stage: 'qualified', count: 0, value: 0, expected_revenue: 0 },
          { stage: 'proposal', count: 1, value: 10000, expected_revenue: 5000 },
          { stage: 'negotiation', count: 0, value: 0, expected_revenue: 0 },
        ]}
        expected={8000}
      />,
    );
    const segments = [...container.querySelectorAll<HTMLElement>('.stagebar span')];
    expect(segments.map((segment) => segment.style.flexGrow)).toEqual(['30000', '10000']);
    expect(screen.getAllByText('0 deals · $0 expected')).toHaveLength(2);
  });

  it('shows zeroes for an empty pipeline', () => {
    const { container } = renderWithApp(<StageBreakdown stages={[]} expected={0} />);
    expect(screen.getByText('0 deals', { selector: '.hint' })).toBeInTheDocument();
    expect(container.querySelectorAll('.stagebar span')).toHaveLength(0);
    expect(screen.getByText('Expected revenue').nextElementSibling).toHaveTextContent('$0');
  });
});
