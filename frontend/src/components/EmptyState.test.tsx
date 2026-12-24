import { render, screen } from '@testing-library/react';
import { EmptyState, LoadError, Loading } from './EmptyState';

describe('EmptyState', () => {
  it('says what is missing and offers the action', () => {
    render(<EmptyState action={<button type="button">New deal</button>}>No deals yet.</EmptyState>);
    expect(screen.getByText(/No deals yet\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New deal' })).toBeInTheDocument();
  });

  it('shows an accent line when given one', () => {
    render(<EmptyState accent="All clear">Nothing is due.</EmptyState>);
    expect(screen.getByText('All clear')).toBeInTheDocument();
    expect(screen.getByText(/Nothing is due\./)).toBeInTheDocument();
  });
});

describe('Loading', () => {
  it('announces what is loading', () => {
    render(<Loading what="deals" />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading deals…');
  });
});

describe('LoadError', () => {
  it('shows the error message as an alert', () => {
    render(<LoadError error={new Error("Can't reach Accountable's server.")} />);
    expect(screen.getByRole('alert')).toHaveTextContent("Can't reach Accountable's server.");
  });
});
