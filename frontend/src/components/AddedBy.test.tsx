import { render, screen } from '@testing-library/react';
import { AddedBy, RecordAuthors } from './AddedBy';

describe('AddedBy', () => {
  it("shows the person's name", () => {
    render(<AddedBy name="Maya Chen" />);
    expect(screen.getByText('Maya Chen')).toBeInTheDocument();
  });

  it('says "Sample data" when there is no name', () => {
    render(<AddedBy name={null} />);
    expect(screen.getByText('Sample data')).toBeInTheDocument();
  });

  it('adds nothing but the name unless asked to announce it', () => {
    const { container } = render(<AddedBy name="Maya Chen" />);
    expect(container).toHaveTextContent(/^Maya Chen$/);
  });

  it.each([
    ['Maya Chen', 'Added by Maya Chen'],
    [null, 'Added by Sample data'],
  ])('can announce who added it, for screen readers (%s)', (name, spoken) => {
    const { container } = render(<AddedBy name={name} announce />);
    expect(container).toHaveTextContent(spoken);
    expect(screen.getByText('Added by')).toHaveClass('visually-hidden');
  });
});

describe('RecordAuthors', () => {
  function rows(addedBy: string | null, changedBy: string | null) {
    render(
      <dl>
        <RecordAuthors addedBy={addedBy} changedBy={changedBy} />
      </dl>,
    );
    const terms = screen.getAllByRole('term');
    const values = screen.getAllByRole('definition');
    return Object.fromEntries(terms.map((term, i) => [term.textContent, values[i].textContent]));
  }

  it('shows who added the record and who last changed it', () => {
    expect(rows('Maya Chen', 'Dan Whitaker')).toEqual({
      'Added by': 'Maya Chen',
      'Last changed by': 'Dan Whitaker',
    });
  });

  it('says "Sample data" for a record nobody has added or changed', () => {
    expect(rows(null, null)).toEqual({
      'Added by': 'Sample data',
      'Last changed by': 'Sample data',
    });
  });

  it('can show a sample record that a person has since changed', () => {
    expect(rows(null, 'Maya Chen')).toEqual({
      'Added by': 'Sample data',
      'Last changed by': 'Maya Chen',
    });
  });
});
