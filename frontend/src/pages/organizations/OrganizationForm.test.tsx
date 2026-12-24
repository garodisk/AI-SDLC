import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import type { OrganizationDetail } from '../../api/organizations';
import { organizationDetail, organizationRow } from '../../test/contactsorgs';
import { failure, fakeApi, renderWithApp, type Routes } from '../../test/render';
import { OrganizationForm } from './OrganizationForm';

const northwind = organizationRow({ notes: 'Prefers email.' });

function setup(props: Partial<Parameters<typeof OrganizationForm>[0]> = {}, routes: Routes = {}) {
  const calls = fakeApi({
    'POST /api/organizations': (body) => ({ ...organizationDetail(), id: 99, ...(body as object) }),
    'PUT /api/organizations/1': (body) => ({ ...organizationDetail(), ...(body as object) }),
    ...routes,
  });
  const onClose = vi.fn();
  const onSaved = vi.fn();
  renderWithApp(<OrganizationForm onClose={onClose} onSaved={onSaved} {...props} />);
  return { calls, onClose, onSaved, user: userEvent.setup() };
}

const save = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Save' }));

describe('OrganizationForm', () => {
  it('opens with the cursor in the Name field', () => {
    setup();
    expect(screen.getByLabelText(/Name/)).toHaveFocus();
  });

  it('is titled for a new organization', () => {
    setup();
    expect(screen.getByRole('dialog', { name: 'New organization' })).toBeInTheDocument();
  });

  it('is titled for editing when it is given an organization', () => {
    setup({ organization: northwind });
    expect(screen.getByRole('dialog', { name: 'Edit organization' })).toBeInTheDocument();
  });

  describe('validation', () => {
    it('asks for a name before saving', async () => {
      const { user, calls } = setup();
      await save(user);
      expect(await screen.findByText('Enter a name.')).toBeInTheDocument();
      expect(screen.getByLabelText(/Name/)).toBeInvalid();
      expect(calls.some((c) => c.method === 'POST')).toBe(false);
    });

    it('does not accept a name of only spaces', async () => {
      const { user } = setup();
      await user.type(screen.getByLabelText(/Name/), '   ');
      await save(user);
      expect(await screen.findByText('Enter a name.')).toBeInTheDocument();
    });

    it.each([
      ['Name', /Name/, 'Keep the name under 120 characters.', 121],
      ['Website', 'Website', 'That website is too long.', 301],
      ['Notes', 'Notes', 'Keep the notes under 5,000 characters.', 5001],
    ])('does not accept %s that are too long', async (_field, label, message, length) => {
      const { user, calls } = setup();
      await user.type(screen.getByLabelText(/Name/), 'Northwind Labs');
      await user.click(screen.getByLabelText(label));
      await user.paste('x'.repeat(length));
      await save(user);
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(calls.some((c) => c.method === 'POST')).toBe(false);
    });

    it('takes the longest name, website and notes it allows', async () => {
      const { user, onClose } = setup();
      await user.click(screen.getByLabelText(/Name/));
      await user.paste('n'.repeat(120));
      await user.click(screen.getByLabelText('Website'));
      await user.paste('w'.repeat(300));
      await user.click(screen.getByLabelText('Notes'));
      await user.paste('x'.repeat(5000));
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
    });
  });

  describe('saving a new organization', () => {
    it('sends the optional fields left empty as nothing', async () => {
      const { user, calls, onClose } = setup();
      await user.type(screen.getByLabelText(/Name/), 'Northwind Labs');
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
        name: 'Northwind Labs',
        website: null,
        industry: null,
        notes: null,
      });
    });

    it('sends everything that was filled in', async () => {
      const { user, calls, onClose } = setup();
      await user.type(screen.getByLabelText(/Name/), 'Northwind Labs');
      await user.type(screen.getByLabelText('Website'), 'https://northwind.example');
      await user.selectOptions(screen.getByLabelText('Industry'), 'Financial services');
      await user.type(screen.getByLabelText('Notes'), 'Prefers email.');
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
        name: 'Northwind Labs',
        website: 'https://northwind.example',
        industry: 'Financial services',
        notes: 'Prefers email.',
      });
    });

    it('offers every industry, and "Not set"', () => {
      setup();
      const options = screen.getAllByRole('option').map((option) => option.textContent);
      expect(options).toEqual([
        'Not set',
        'Software',
        'Financial services',
        'Healthcare',
        'Retail',
        'Manufacturing',
        'Logistics',
        'Education',
        'Media',
        'Professional services',
        'Other',
      ]);
    });

    it('drops the spaces around the name and website, and treats a website of spaces as empty', async () => {
      const { user, calls, onClose } = setup();
      await user.type(screen.getByLabelText(/Name/), '  Northwind Labs  ');
      await user.type(screen.getByLabelText('Website'), '   ');
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({
        name: 'Northwind Labs',
        website: null,
      });
    });

    it('lets Enter in a field save it', async () => {
      const { user, calls, onClose } = setup();
      await user.type(screen.getByLabelText(/Name/), 'Northwind Labs{Enter}');
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(calls.some((c) => c.method === 'POST')).toBe(true);
    });

    it('says it was saved, hands the saved organization on, and closes', async () => {
      const { user, onClose, onSaved } = setup();
      await user.type(screen.getByLabelText(/Name/), 'Northwind Labs');
      await save(user);
      expect(await screen.findByText('Organization saved')).toBeInTheDocument();
      expect(onSaved).toHaveBeenCalledWith(
        expect.objectContaining({ id: 99, name: 'Northwind Labs' }),
      );
      expect(onClose).toHaveBeenCalled();
    });

    it('works without anyone listening for the saved organization', async () => {
      const { user, onClose } = setup({ onSaved: undefined });
      await user.type(screen.getByLabelText(/Name/), 'Northwind Labs');
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
    });

    it('shows Saving… and cannot be saved again while the server is working', async () => {
      let answer!: (organization: OrganizationDetail) => void;
      const { user, onClose } = setup(
        {},
        {
          'POST /api/organizations': () =>
            new Promise<OrganizationDetail>((resolve) => (answer = resolve)),
        },
      );
      await user.type(screen.getByLabelText(/Name/), 'Northwind Labs');
      await save(user);

      expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();
      expect(onClose).not.toHaveBeenCalled();
      answer(organizationDetail());
      await waitFor(() => expect(onClose).toHaveBeenCalled());
    });
  });

  describe('when the server refuses', () => {
    it('shows its message, stays open with what was typed, and can be tried again', async () => {
      let refuse = true;
      const { user, onClose, onSaved } = setup(
        {},
        {
          'POST /api/organizations': (body) =>
            refuse
              ? failure(422, 'That name is taken.')
              : { ...organizationDetail(), id: 99, ...(body as object) },
        },
      );
      await user.type(screen.getByLabelText(/Name/), 'Northwind Labs');
      await save(user);

      expect(await screen.findByRole('alert')).toHaveTextContent('That name is taken.');
      expect(screen.getByLabelText(/Name/)).toHaveValue('Northwind Labs');
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
      expect(onClose).not.toHaveBeenCalled();
      expect(onSaved).not.toHaveBeenCalled();
      expect(screen.queryByText('Organization saved')).not.toBeInTheDocument();

      refuse = false;
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(onSaved).toHaveBeenCalled();
    });

    it("says the server can't be reached when it doesn't answer", async () => {
      const { user } = setup(
        {},
        { 'POST /api/organizations': () => Promise.reject(new TypeError('Failed to fetch')) },
      );
      await user.type(screen.getByLabelText(/Name/), 'Northwind Labs');
      await save(user);
      expect(await screen.findByRole('alert')).toHaveTextContent(
        "Can't reach Accountable's server",
      );
    });
  });

  describe('closing without saving', () => {
    it('closes on Cancel, and saves nothing', async () => {
      const { user, calls, onClose } = setup();
      await user.type(screen.getByLabelText(/Name/), 'Northwind Labs');
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(onClose).toHaveBeenCalled();
      expect(calls.some((c) => c.method === 'POST')).toBe(false);
    });

    it('closes on Escape', async () => {
      const { user, onClose } = setup();
      await user.keyboard('{Escape}');
      expect(onClose).toHaveBeenCalled();
    });
  });

  describe('editing an organization', () => {
    it("starts with the organization's own details, and saves changes to them", async () => {
      const { user, calls, onClose } = setup({ organization: northwind });
      expect(screen.getByLabelText(/Name/)).toHaveValue('Northwind Labs');
      expect(screen.getByLabelText('Website')).toHaveValue('https://northwind.example');
      expect(screen.getByLabelText('Industry')).toHaveValue('Software');
      expect(screen.getByLabelText('Notes')).toHaveValue('Prefers email.');

      await user.selectOptions(screen.getByLabelText('Industry'), 'Retail');
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({
        name: 'Northwind Labs',
        website: 'https://northwind.example',
        industry: 'Retail',
        notes: 'Prefers email.',
      });
    });

    it('can clear a detail, which is then sent as nothing', async () => {
      const { user, calls, onClose } = setup({ organization: northwind });
      await user.clear(screen.getByLabelText('Notes'));
      await user.selectOptions(screen.getByLabelText('Industry'), 'Not set');
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({
        industry: null,
        notes: null,
      });
    });

    it('starts empty where the organization has nothing', () => {
      setup({ organization: organizationRow({ website: null, industry: null, notes: null }) });
      expect(screen.getByLabelText('Website')).toHaveValue('');
      expect(screen.getByLabelText('Industry')).toHaveValue('');
      expect(screen.getByLabelText('Notes')).toHaveValue('');
    });
  });
});
