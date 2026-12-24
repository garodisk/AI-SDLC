import * as Menu from '@radix-ui/react-dropdown-menu';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type FormEvent, type ReactNode } from 'react';
import { vi } from 'vitest';
import { renderWithApp } from '../test/render';
import { FormDialog } from './FormDialog';

function Dialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="New thing"
      onSubmit={(event) => event.preventDefault()}
    >
      <input aria-label="Name" />
    </FormDialog>
  );
}

function OpenedByButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        New thing
      </button>
      <Dialog open={open} onOpenChange={setOpen} />
    </>
  );
}

function OpenedFromMenu() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Menu.Root>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Portal>
          <Menu.Content>
            <Menu.Item onSelect={() => setOpen(true)}>Edit</Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      <Dialog open={open} onOpenChange={setOpen} />
    </>
  );
}

const dialogClosed = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('FormDialog focus', () => {
  it('goes back to the button that opened the dialog, when it closes', async () => {
    const user = userEvent.setup();
    renderWithApp(<OpenedByButton />);
    await user.click(screen.getByRole('button', { name: 'New thing' }));
    expect(await screen.findByLabelText('Name')).toHaveFocus();

    await user.keyboard('{Escape}');
    await dialogClosed();
    expect(screen.getByRole('button', { name: 'New thing' })).toHaveFocus();
  });

  it("goes back to a menu's button when the dialog was opened from an item in the menu", async () => {
    const user = userEvent.setup();
    renderWithApp(<OpenedFromMenu />);
    screen.getByRole('button', { name: 'Actions' }).focus();
    await user.keyboard('{Enter}');
    (await screen.findByRole('menuitem', { name: 'Edit' })).focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByLabelText('Name')).toHaveFocus();

    await user.keyboard('{Escape}');
    await dialogClosed();
    expect(screen.getByRole('button', { name: 'Actions' })).toHaveFocus();
  });
});

interface Options {
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  saving?: boolean;
  error?: string | null;
  children?: ReactNode;
}

function Page({ onSubmit = (event) => event.preventDefault(), saving, error, children }: Options) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        New deal
      </button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="New deal"
        onSubmit={onSubmit}
        saving={saving}
        error={error}
      >
        {children ?? <input aria-label="Name" />}
      </FormDialog>
    </>
  );
}

async function openDialog(options: Options = {}) {
  const user = userEvent.setup();
  renderWithApp(<Page {...options} />);
  await user.click(screen.getByRole('button', { name: 'New deal' }));
  return user;
}

describe('FormDialog', () => {
  it('is closed until opened', () => {
    renderWithApp(<Page />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows its title and fields, with Save and Cancel', async () => {
    await openDialog();
    expect(screen.getByRole('dialog', { name: 'New deal' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('opens with the caret after the text in the first field, not the text selected', async () => {
    await openDialog({ children: <input aria-label="Name" defaultValue="Rollout" /> });
    const name = screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
    expect(name).toHaveFocus();
    expect(name.selectionStart).toBe('Rollout'.length);
    expect(name.selectionEnd).toBe('Rollout'.length);
  });

  it('opens with focus inside the dialog when it has no fields', async () => {
    await openDialog({ children: <p>Nothing to fill in.</p> });
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement);
  });

  it('submits when Save is pressed', async () => {
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    const user = await openDialog({ onSubmit });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('submits when Enter is pressed in a single-line field', async () => {
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    const user = await openDialog({ onSubmit });
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Rollout{Enter}');
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('shows the error as an alert', async () => {
    await openDialog({ error: 'Name is already used.' });
    expect(screen.getByRole('alert')).toHaveTextContent('Name is already used.');
  });

  it('shows no alert when there is no error', async () => {
    await openDialog({ error: null });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says Saving… and stops a second save while saving', async () => {
    await openDialog({ saving: true });
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  it('closes on Cancel', async () => {
    const user = await openDialog();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
