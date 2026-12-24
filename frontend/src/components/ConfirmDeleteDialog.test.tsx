import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { vi } from 'vitest';
import { failure, fakeApi, renderWithApp } from '../test/render';
import { ConfirmDeleteDialog, deleteMessage } from './ConfirmDeleteDialog';

describe('deleteMessage', () => {
  it('describes an organization', () => {
    expect(
      deleteMessage('organization', 'Northwind Labs', { contacts: 4, deals: 3, activities: 14 }),
    ).toBe(
      'Delete Northwind Labs? Its 3 deals and their 14 activities will also be deleted. Its 4 contacts will be kept, with no organization.',
    );
    expect(deleteMessage('organization', 'A', { contacts: 1, deals: 1, activities: 1 })).toBe(
      'Delete A? Its 1 deal and its 1 activity will also be deleted. Its 1 contact will be kept, with no organization.',
    );
    expect(deleteMessage('organization', 'A', { contacts: 0, deals: 2, activities: 0 })).toBe(
      'Delete A? Its 2 deals will also be deleted.',
    );
  });

  it('describes a contact, saying "their"', () => {
    expect(deleteMessage('contact', 'Maya Chen', { contacts: 0, deals: 2, activities: 6 })).toBe(
      'Delete Maya Chen? Their 6 activities will also be deleted. 2 deals will be kept, with no main contact.',
    );
    expect(deleteMessage('contact', 'Maya Chen', { contacts: 0, deals: 1, activities: 1 })).toBe(
      'Delete Maya Chen? Their 1 activity will also be deleted. 1 deal will be kept, with no main contact.',
    );
  });

  it('describes a deal', () => {
    expect(
      deleteMessage('deal', 'Analytics platform rollout', { contacts: 0, deals: 0, activities: 9 }),
    ).toBe('Delete Analytics platform rollout? Its 9 activities will also be deleted.');
  });

  it('says only that it cannot be undone when nothing is linked', () => {
    expect(deleteMessage('contact', 'Maya Chen', { contacts: 0, deals: 0, activities: 0 })).toBe(
      "Delete Maya Chen? This can't be undone.",
    );
  });
});

describe('ConfirmDeleteDialog', () => {
  it('loads the counts, and starts with focus on Cancel', async () => {
    fakeApi({ 'GET /api/deals/7/delete-impact': () => ({ contacts: 0, deals: 0, activities: 2 }) });
    renderWithApp(
      <ConfirmDeleteDialog
        open
        onOpenChange={() => {}}
        kind="deal"
        id={7}
        name="Rollout"
        onConfirm={vi.fn()}
      />,
    );
    expect(
      await screen.findByText('Delete Rollout? Its 2 activities will also be deleted.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
  });

  it('uses the message it is given, without asking the server', () => {
    const calls = fakeApi({});
    renderWithApp(
      <ConfirmDeleteDialog
        open
        onOpenChange={() => {}}
        message="Delete this call from 20 December?"
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByText('Delete this call from 20 December?')).toBeInTheDocument();
    expect(screen.getByRole('alertdialog', { name: 'Delete this?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
    expect(calls).toEqual([]);
  });

  it('cannot delete until the counts have loaded', async () => {
    let answer!: (impact: object) => void;
    fakeApi({
      'GET /api/contacts/3/delete-impact': () => new Promise((resolve) => (answer = resolve)),
    });
    renderWithApp(
      <ConfirmDeleteDialog
        open
        onOpenChange={() => {}}
        kind="contact"
        id={3}
        name="Maya Chen"
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByText('Checking what else this affects…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();

    answer({ contacts: 0, deals: 0, activities: 0 });
    expect(await screen.findByText("Delete Maya Chen? This can't be undone.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
  });

  it("says so, and cannot delete, when the counts can't be loaded", async () => {
    fakeApi({ 'GET /api/deals/7/delete-impact': () => failure(500, 'The server had a problem.') });
    renderWithApp(
      <ConfirmDeleteDialog
        open
        onOpenChange={() => {}}
        kind="deal"
        id={7}
        name="Rollout"
        onConfirm={vi.fn()}
      />,
    );
    expect(await screen.findByText('The server had a problem.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
  });

  it('does not ask the server while it is closed', () => {
    const calls = fakeApi({});
    renderWithApp(
      <ConfirmDeleteDialog
        open={false}
        onOpenChange={() => {}}
        kind="deal"
        id={7}
        name="Rollout"
        onConfirm={vi.fn()}
      />,
    );
    expect(calls).toEqual([]);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('deletes, says Deleting… meanwhile, and then closes', async () => {
    let finish!: () => void;
    const onConfirm = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const onOpenChange = vi.fn();
    renderWithApp(
      <ConfirmDeleteDialog
        open
        onOpenChange={onOpenChange}
        message="Delete this note?"
        onConfirm={onConfirm}
      />,
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('button', { name: 'Deleting…' })).toBeDisabled();
    expect(onOpenChange).not.toHaveBeenCalled();

    finish();
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('stays open and shows the error when deleting fails, and can be tried again', async () => {
    const onConfirm = vi
      .fn()
      .mockRejectedValueOnce(new Error('The server had a problem.'))
      .mockResolvedValueOnce(undefined);
    const onOpenChange = vi.fn();
    renderWithApp(
      <ConfirmDeleteDialog
        open
        onOpenChange={onOpenChange}
        message="Delete this note?"
        onConfirm={onConfirm}
      />,
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The server had a problem.');
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('closes on Cancel and on Escape, without deleting', async () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    renderWithApp(
      <ConfirmDeleteDialog
        open
        onOpenChange={onOpenChange}
        message="Delete this note?"
        onConfirm={onConfirm}
      />,
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('forgets an earlier failure when it is opened again', async () => {
    function Page() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Delete note
          </button>
          <ConfirmDeleteDialog
            open={open}
            onOpenChange={setOpen}
            message="Delete this note?"
            onConfirm={() => Promise.reject(new Error('Not now.'))}
          />
        </>
      );
    }
    renderWithApp(<Page />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not now.');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Delete note' }));

    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('gives focus back to the button that opened it', async () => {
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Delete note
          </button>
          <ConfirmDeleteDialog
            open={open}
            onOpenChange={setOpen}
            message="Delete this note?"
            onConfirm={vi.fn()}
          />
        </>
      );
    }
    renderWithApp(<Page />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Delete note' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete note' })).toHaveFocus();
  });
});
