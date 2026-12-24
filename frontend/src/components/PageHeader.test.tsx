import { render, screen } from '@testing-library/react';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('shows the title as the page heading', () => {
    render(<PageHeader title="Deals" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Deals' })).toBeInTheDocument();
  });

  it('shows the sub line, the actions and what comes before the title', () => {
    render(
      <PageHeader
        title="Northwind Labs"
        sub="Software, 4 contacts"
        before={<a href="/organizations">Back to organizations</a>}
        actions={<button type="button">Edit</button>}
      />,
    );
    expect(screen.getByText('Software, 4 contacts')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to organizations' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
  });

  it('leaves out the sub line and the actions when there are none', () => {
    const { container } = render(<PageHeader title="Deals" />);
    expect(container).toHaveTextContent(/^Deals$/);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
