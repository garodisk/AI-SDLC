import { render, screen } from '@testing-library/react';
import { Panel } from './Panel';

describe('Panel', () => {
  it('is a region named by its title', () => {
    render(<Panel title="Recent activity">Content</Panel>);
    expect(screen.getByRole('region', { name: 'Recent activity' })).toHaveTextContent('Content');
    expect(screen.getByRole('heading', { level: 2, name: 'Recent activity' })).toBeInTheDocument();
  });

  it('names a region correctly when the title has punctuation', () => {
    render(<Panel title="Won & lost, by month">Chart</Panel>);
    expect(screen.getByRole('region', { name: 'Won & lost, by month' })).toBeInTheDocument();
  });

  it('is named by a title that is not plain text, given an id for its heading', () => {
    render(
      <Panel title={<em>Overdue</em>} labelledBy="overdue-title">
        Content
      </Panel>,
    );
    expect(screen.getByRole('region', { name: 'Overdue' })).toBeInTheDocument();
  });

  it('shows the hint and the actions beside the title', () => {
    render(
      <Panel title="Follow-ups" hint="Next 7 days" actions={<button type="button">Add</button>}>
        Content
      </Panel>,
    );
    expect(screen.getByText('Next 7 days')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
  });

  it('shows the actions even without a title', () => {
    render(<Panel actions={<button type="button">Add</button>}>Content</Panel>);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
  });

  it('has no header when it has no title and no actions', () => {
    render(<Panel>Just content</Panel>);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(screen.getByText('Just content')).toBeInTheDocument();
  });
});
