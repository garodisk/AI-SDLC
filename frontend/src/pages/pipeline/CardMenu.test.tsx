import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { deal } from '../../test/fixtures';
import { renderWithApp } from '../../test/render';
import { CardMenu } from './CardMenu';

const proposal = deal({ name: 'Annual renewal', stage: 'proposal' });

function setup() {
  const handlers = { onMove: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn() };
  renderWithApp(<CardMenu deal={proposal} {...handlers} />);
  const user = userEvent.setup();
  const open = () => user.click(screen.getByRole('button', { name: 'Actions for Annual renewal' }));
  return { ...handlers, user, open };
}

describe('CardMenu', () => {
  it('is closed until its button is pressed', async () => {
    const { open } = setup();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await open();
    expect(await screen.findByRole('menu')).toBeInTheDocument();
  });

  it('offers every other stage, in pipeline order, then Edit and Delete', async () => {
    const { open } = setup();
    await open();
    const items = await screen.findAllByRole('menuitem');
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      'New',
      'Qualified',
      'Negotiation',
      'Won',
      'Lost',
      'Edit',
      'Delete',
    ]);
    expect(screen.getByText('Move to stage')).toBeInTheDocument();
  });

  it('moves the deal to the chosen stage', async () => {
    const { open, user, onMove } = setup();
    await open();
    await user.click(await screen.findByRole('menuitem', { name: 'Won' }));
    expect(onMove).toHaveBeenCalledExactlyOnceWith('won');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('edits the deal', async () => {
    const { open, user, onEdit, onMove, onDelete } = setup();
    await open();
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onMove).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('deletes the deal', async () => {
    const { open, user, onDelete, onEdit } = setup();
    await open();
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onEdit).not.toHaveBeenCalled();
  });

  it('works by keyboard alone', async () => {
    const { user, onMove } = setup();
    screen.getByRole('button', { name: 'Actions for Annual renewal' }).focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('menu');
    // The first option, New, has the focus; the arrow goes to the one after it.
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onMove).toHaveBeenCalledExactlyOnceWith('qualified');
  });

  it('closes on Escape without doing anything', async () => {
    const { open, user, onMove, onEdit, onDelete } = setup();
    await open();
    await screen.findByRole('menu');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(onMove).not.toHaveBeenCalled();
    expect(onEdit).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
  });
});
