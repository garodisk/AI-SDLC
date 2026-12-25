import { screen, within } from '@testing-library/react';
import { renderWithApp } from '../../test/render';
import { dashboard } from '../../test/dashboard';
import { Funnel } from './Funnel';

function rows() {
  return screen.getAllByRole('listitem');
}

describe('Funnel', () => {
  it('shows the value and number of deals reaching each stage, from New down to Won', () => {
    renderWithApp(<Funnel steps={dashboard().funnel} />);

    expect(screen.getByRole('heading', { name: 'Sales funnel' })).toBeInTheDocument();
    expect(rows().map((row) => row.textContent)).toEqual([
      'New$400,000100% · 20 deals',
      'Qualified$300,00075% · 14 deals',
      'Proposal$200,00050% · 10 deals',
      'Negotiation$120,00030% · 8 deals',
      'Won$100,00025% · 8 deals',
    ]);
  });

  it('says "1 deal" for a single deal', () => {
    renderWithApp(<Funnel steps={[{ stage: 'new', count: 1, value: 5000 }]} />);
    expect(within(rows()[0]).getByText('100% · 1 deal')).toBeInTheDocument();
  });

  it('rounds each share to a whole percentage of the first stage', () => {
    renderWithApp(
      <Funnel
        steps={[
          { stage: 'new', count: 3, value: 30000 },
          { stage: 'qualified', count: 2, value: 20000 },
          { stage: 'proposal', count: 1, value: 10 },
        ]}
      />,
    );
    expect(screen.getByText('67% · 2 deals')).toBeInTheDocument();
    expect(screen.getByText('0% · 1 deal')).toBeInTheDocument();
  });

  it('shows 0% everywhere, and no NaN, when nothing was created in the last 12 months', () => {
    renderWithApp(
      <Funnel
        steps={[
          { stage: 'new', count: 0, value: 0 },
          { stage: 'qualified', count: 0, value: 0 },
        ]}
      />,
    );
    expect(screen.getAllByText('0% · 0 deals')).toHaveLength(2);
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();
  });

  it('draws bars that narrow with each stage and never vanish', () => {
    const { container } = renderWithApp(
      <Funnel
        steps={[
          { stage: 'new', count: 10, value: 100000 },
          { stage: 'qualified', count: 5, value: 50000 },
          { stage: 'proposal', count: 1, value: 10 },
        ]}
      />,
    );
    const widths = [...container.querySelectorAll<HTMLElement>('.f-bar')].map(
      (bar) => bar.style.width,
    );
    expect(widths).toEqual(['100%', '50%', '1%']);
  });

  it('shows an empty funnel without steps', () => {
    renderWithApp(<Funnel steps={[]} />);
    expect(screen.getByRole('heading', { name: 'Sales funnel' })).toBeInTheDocument();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });
});
