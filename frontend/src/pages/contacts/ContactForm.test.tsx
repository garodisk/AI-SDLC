import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import type { ContactDetail } from '../../api/contacts';
import { contactDetail, contactRow, organizationRow } from '../../test/contactsorgs';
import { failure, fakeApi, renderWithApp, type Routes } from '../../test/render';
import { ContactForm } from './ContactForm';

const organizations = [organizationRow(), organizationRow({ id: 2, name: 'Atlas Financial' })];

const maya = contactRow({ id: 11, phone: null, email: 'maya@northwind.example' });

function setup(props: Partial<Parameters<typeof ContactForm>[0]> = {}, routes: Routes = {}) {
  const calls = fakeApi({
    'GET /api/organizations': () => organizations,
    'POST /api/contacts': (body) => ({ ...contactDetail(), id: 99, ...(body as object) }),
    'PUT /api/contacts/11': (body) => ({ ...contactDetail(), id: 11, ...(body as object) }),
    ...routes,
  });
  const onClose = vi.fn();
  const onSaved = vi.fn();
  renderWithApp(<ContactForm onClose={onClose} onSaved={onSaved} {...props} />);
  return { calls, onClose, onSaved, user: userEvent.setup() };
}

const save = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Save' }));

async function chooseOrganization(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('combobox', { name: 'Organization' }));
  await user.click(await screen.findByRole('option', { name }));
}

describe('ContactForm', () => {
  it('opens with the cursor in the Name field', () => {
    setup();
    expect(screen.getByLabelText(/Name/)).toHaveFocus();
  });

  it('is titled for a new contact', () => {
    setup();
    expect(screen.getByRole('dialog', { name: 'New contact' })).toBeInTheDocument();
  });

  it('is titled for editing when it is given a contact', () => {
    setup({ contact: maya });
    expect(screen.getByRole('dialog', { name: 'Edit contact' })).toBeInTheDocument();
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

    it('asks for an email address that looks like one', async () => {
      const { user, calls } = setup();
      await user.type(screen.getByLabelText(/Name/), 'Maya Chen');
      await user.type(screen.getByLabelText('Email'), 'maya@');
      await save(user);
      expect(
        await screen.findByText('Enter an email address like name@company.com.'),
      ).toBeInTheDocument();
      expect(screen.getByLabelText('Email')).toBeInvalid();
      expect(calls.some((c) => c.method === 'POST')).toBe(false);
    });

    it.each([
      ['Name', /Name/, 'Keep the name under 120 characters.', 121],
      ['Job title', 'Job title', 'Keep the job title under 120 characters.', 121],
      ['Phone', 'Phone', 'That phone number is too long.', 61],
    ])('does not accept a %s that is too long', async (_field, label, message, length) => {
      const { user, calls } = setup();
      await user.type(screen.getByLabelText(/Name/), 'Maya Chen');
      await user.click(screen.getByLabelText(label));
      await user.paste('x'.repeat(length));
      await save(user);
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(calls.some((c) => c.method === 'POST')).toBe(false);
    });

    it('takes the longest name, job title and phone number it allows', async () => {
      const { user, onClose } = setup();
      await user.click(screen.getByLabelText(/Name/));
      await user.paste('n'.repeat(120));
      await user.click(screen.getByLabelText('Job title'));
      await user.paste('j'.repeat(120));
      await user.click(screen.getByLabelText('Phone'));
      await user.paste('5'.repeat(60));
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
    });
  });

  describe('saving a new contact', () => {
    it('sends the optional fields left empty as nothing', async () => {
      const { user, calls, onClose } = setup();
      await user.type(screen.getByLabelText(/Name/), 'Maya Chen');
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
        name: 'Maya Chen',
        email: null,
        phone: null,
        job_title: null,
        organization_id: null,
        status: 'lead',
      });
    });

    it('sends everything that was filled in', async () => {
      const { user, calls, onClose } = setup();
      await user.type(screen.getByLabelText(/Name/), 'Maya Chen');
      await user.type(screen.getByLabelText('Email'), 'maya@northwind.example');
      await user.type(screen.getByLabelText('Phone'), '555 0100');
      await user.type(screen.getByLabelText('Job title'), 'Head of Sales');
      await user.selectOptions(screen.getByLabelText(/Status/), 'customer');
      await chooseOrganization(user, 'Atlas Financial');
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
        name: 'Maya Chen',
        email: 'maya@northwind.example',
        phone: '555 0100',
        job_title: 'Head of Sales',
        organization_id: 2,
        status: 'customer',
      });
    });

    it('drops the spaces around what was typed, and treats spaces alone as empty', async () => {
      const { user, calls, onClose } = setup();
      await user.type(screen.getByLabelText(/Name/), '  Maya Chen  ');
      await user.type(screen.getByLabelText('Job title'), '  Head of Sales ');
      await user.type(screen.getByLabelText('Phone'), '   ');
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({
        name: 'Maya Chen',
        job_title: 'Head of Sales',
        phone: null,
      });
    });

    it('lets Enter in a field save it', async () => {
      const { user, calls, onClose } = setup();
      await user.type(screen.getByLabelText(/Name/), 'Maya Chen{Enter}');
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(calls.some((c) => c.method === 'POST')).toBe(true);
    });

    it('says it was saved, hands the saved contact on, and closes', async () => {
      const { user, onClose, onSaved } = setup();
      await user.type(screen.getByLabelText(/Name/), 'Maya Chen');
      await save(user);
      expect(await screen.findByText('Contact saved')).toBeInTheDocument();
      expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 99, name: 'Maya Chen' }));
      expect(onClose).toHaveBeenCalled();
    });

    it('works without anyone listening for the saved contact', async () => {
      const { user, onClose } = setup({ onSaved: undefined });
      await user.type(screen.getByLabelText(/Name/), 'Maya Chen');
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
    });

    it('shows Saving… and cannot be saved again while the server is working', async () => {
      let answer!: (contact: ContactDetail) => void;
      const { user, onClose } = setup(
        {},
        { 'POST /api/contacts': () => new Promise<ContactDetail>((resolve) => (answer = resolve)) },
      );
      await user.type(screen.getByLabelText(/Name/), 'Maya Chen');
      await save(user);

      expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();
      expect(onClose).not.toHaveBeenCalled();
      answer(contactDetail());
      await waitFor(() => expect(onClose).toHaveBeenCalled());
    });
  });

  describe('when the server refuses', () => {
    it('shows its message, stays open with what was typed, and can be tried again', async () => {
      let refuse = true;
      const { user, onClose, onSaved } = setup(
        {},
        {
          'POST /api/contacts': (body) =>
            refuse
              ? failure(422, 'That email is already used.')
              : { ...contactDetail(), id: 99, ...(body as object) },
        },
      );
      await user.type(screen.getByLabelText(/Name/), 'Maya Chen');
      await save(user);

      expect(await screen.findByRole('alert')).toHaveTextContent('That email is already used.');
      expect(screen.getByLabelText(/Name/)).toHaveValue('Maya Chen');
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
      expect(onClose).not.toHaveBeenCalled();
      expect(onSaved).not.toHaveBeenCalled();
      expect(screen.queryByText('Contact saved')).not.toBeInTheDocument();

      refuse = false;
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(onSaved).toHaveBeenCalled();
    });

    it("says the server can't be reached when it doesn't answer", async () => {
      const { user } = setup(
        {},
        { 'POST /api/contacts': () => Promise.reject(new TypeError('Failed to fetch')) },
      );
      await user.type(screen.getByLabelText(/Name/), 'Maya Chen');
      await save(user);
      expect(await screen.findByRole('alert')).toHaveTextContent(
        "Can't reach Accountable's server",
      );
    });
  });

  describe('closing without saving', () => {
    it('closes on Cancel, and saves nothing', async () => {
      const { user, calls, onClose } = setup();
      await user.type(screen.getByLabelText(/Name/), 'Maya Chen');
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

  describe('the organization', () => {
    it('starts a new contact in the organization it was opened from', async () => {
      setup({ organizationId: 1 });
      await waitFor(() =>
        expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent(
          'Northwind Labs',
        ),
      );
    });

    it('starts with no organization when it was opened from nowhere', () => {
      setup();
      expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent(
        'No organization',
      );
    });

    it('can take the preset organization away again', async () => {
      const { user, calls, onClose } = setup({ organizationId: 1 });
      await waitFor(() =>
        expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent(
          'Northwind Labs',
        ),
      );
      await user.click(screen.getByRole('combobox', { name: 'Organization' }));
      await user.click(await screen.findByRole('option', { name: 'No organization' }));
      expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent(
        'No organization',
      );
      await user.type(screen.getByLabelText(/Name/), 'Maya Chen');
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ organization_id: null });
    });

    it('finds an organization by searching', async () => {
      const { user } = setup();
      await user.click(screen.getByRole('combobox', { name: 'Organization' }));
      await user.type(await screen.findByPlaceholderText('Search…'), 'atlas');
      expect(screen.getByRole('option', { name: 'Atlas Financial' })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: 'Northwind Labs' })).not.toBeInTheDocument();
    });
  });

  describe('editing a contact', () => {
    it("starts with the contact's own details, and saves changes to them", async () => {
      const { user, calls, onClose } = setup({ contact: maya });
      expect(screen.getByLabelText(/Name/)).toHaveValue('Maya Chen');
      expect(screen.getByLabelText('Email')).toHaveValue('maya@northwind.example');
      expect(screen.getByLabelText('Job title')).toHaveValue('Head of Sales');
      expect(screen.getByLabelText(/Status/)).toHaveValue('qualified');

      await user.type(screen.getByLabelText('Phone'), '555 0100');
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({
        name: 'Maya Chen',
        phone: '555 0100',
        organization_id: 1,
        status: 'qualified',
      });
    });

    it('shows the organization the contact is in', async () => {
      setup({ contact: maya });
      await waitFor(() =>
        expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent(
          'Northwind Labs',
        ),
      );
    });

    it('can clear a detail, which is then sent as nothing', async () => {
      const { user, calls, onClose } = setup({ contact: maya });
      await user.clear(screen.getByLabelText('Email'));
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({ email: null });
    });

    it('keeps a contact with no organization without one, even when opened from an organization', async () => {
      const loner = contactRow({
        id: 11,
        organization_id: null,
        organization_name: null,
        email: null,
        job_title: null,
      });
      const { user, calls, onClose } = setup({ contact: loner, organizationId: 1 });
      expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent(
        'No organization',
      );
      expect(screen.getByLabelText('Email')).toHaveValue('');
      await save(user);
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({
        organization_id: null,
        email: null,
        job_title: null,
      });
    });
  });
});
