import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { vi } from 'vitest';
import { Combobox } from './Combobox';

const options = [
  { value: 1, label: 'Northwind Labs' },
  { value: 2, label: 'Atlas Financial', hint: 'Banking' },
];

function setup(props: Partial<ComponentProps<typeof Combobox>> = {}) {
  const onChange = vi.fn();
  render(
    <>
      <label htmlFor="organization">Organization</label>
      <Combobox
        id="organization"
        value={null}
        onChange={onChange}
        options={options}
        placeholder="Choose an organization"
        {...props}
      />
    </>,
  );
  const trigger = screen.getByRole('combobox', { name: 'Organization' });
  return { onChange, trigger, user: userEvent.setup() };
}

describe('Combobox', () => {
  it('shows the placeholder while nothing is chosen', () => {
    const { trigger } = setup();
    expect(trigger).toHaveTextContent('Choose an organization');
    expect(trigger).not.toHaveTextContent('Atlas Financial');
  });

  it('shows the label of the chosen option', () => {
    const { trigger } = setup({ value: 2 });
    expect(trigger).toHaveTextContent('Atlas Financial');
  });

  it('says whether it is open, and which popup it opens', async () => {
    const { trigger, user } = setup();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const popup = document.getElementById(trigger.getAttribute('aria-controls')!);
    expect(popup).toContainElement(screen.getByRole('listbox'));

    await user.keyboard('{Escape}');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('puts the cursor in the search box when it opens', async () => {
    const { trigger, user } = setup();
    await user.click(trigger);
    expect(screen.getByPlaceholderText('Search…')).toHaveFocus();
  });

  it('chooses an option, then closes', async () => {
    const { trigger, onChange, user } = setup();
    await user.click(trigger);
    await user.click(screen.getByRole('option', { name: /Atlas Financial/ }));
    expect(onChange).toHaveBeenCalledWith(2);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('offers a way to choose nothing, when it has a label for that', async () => {
    const { trigger, onChange, user } = setup({ value: 1, noneLabel: 'No organization' });
    await user.click(trigger);
    await user.click(screen.getByRole('option', { name: 'No organization' }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('narrows the options as you type, and says when none match', async () => {
    const { trigger, user } = setup({ emptyText: 'Nothing like that.' });
    await user.click(trigger);
    await user.keyboard('atlas');
    expect(screen.getByRole('option', { name: /Atlas Financial/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Northwind Labs' })).not.toBeInTheDocument();

    await user.keyboard('zzz');
    expect(screen.getByText('Nothing like that.')).toBeInTheDocument();
  });

  it("doesn't open while disabled", async () => {
    const { trigger, user } = setup({ disabled: true });
    await user.click(trigger);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
