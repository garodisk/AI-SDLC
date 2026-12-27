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
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('shows no heading, and nothing else, before there is a title to show', () => {
    const { container } = renderWithApp(<PageHeader />);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(container).toHaveTextContent('');
  });

  it.each([
    ['no main action', undefined],
    ['a main action', <button type="button">New deal</button>],
  ])('has no dark-mode toggle with %s: the theme is in the user menu', (_case, actions) => {
    renderWithApp(<PageHeader title="Deals" actions={actions} />);
    expect(screen.queryByRole('button', { name: 'Dark mode' })).not.toBeInTheDocument();
    expect(screen.queryAllByRole('button')).toHaveLength(actions ? 1 : 0);
  });
});
