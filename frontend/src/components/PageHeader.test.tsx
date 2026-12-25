import { screen } from '@testing-library/react';
import { renderWithApp } from '../test/render';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('shows the title as the page heading', () => {
    renderWithApp(<PageHeader title="Deals" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Deals' })).toBeInTheDocument();
  });

  it('shows the sub line, the actions and what comes before the title', () => {
    renderWithApp(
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
    const { container } = renderWithApp(<PageHeader title="Deals" />);
    expect(container).toHaveTextContent(/^Deals$/);
    expect(screen.getAllByRole('button')).toHaveLength(1); // the dark-mode toggle
  });

  it('still has the toggle, with no heading, before there is a title to show', () => {
    renderWithApp(<PageHeader />);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dark mode' })).toBeInTheDocument();
  });

  it.each([
    ['no main action', undefined],
    ['a main action', <button type="button">New deal</button>],
  ])('has the dark-mode toggle with %s', (_case, actions) => {
    renderWithApp(<PageHeader title="Deals" actions={actions} />);
    expect(screen.getByRole('button', { name: 'Dark mode' })).toBeInTheDocument();
  });

  it('puts the toggle after the main action, at the right of the header', () => {
    renderWithApp(<PageHeader title="Deals" actions={<button type="button">New deal</button>} />);
    const names = screen.getAllByRole('button').map((button) => button.textContent || 'Dark mode');
    expect(names).toEqual(['New deal', 'Dark mode']);
  });
});
