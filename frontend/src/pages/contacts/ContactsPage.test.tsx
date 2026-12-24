import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Contact } from '../../api/contacts';
import {
  contactDetail,
  contactRow,
  deleteImpact,
  organizationRow,
  renderPagesAt,
} from '../../test/contactsorgs';
import { failure, fakeApi, type Routes } from '../../test/render';

const maya = contactRow();
const tom = contactRow({
  id: 3,
  name: 'Tom Okafor',
  email: null,
  phone: null,
  job_title: null,
  status: 'lead',
  organization_id: null,
  organization_name: null,
});
const hannah = contactRow({
  id: 4,
  name: 'Hannah Becker',
  email: 'hannah@atlas.example',
  phone: '555 0123',
  job_title: 'CFO',
  status: 'customer',
  organization_id: 2,
  organization_name: 'Atlas Financial',
});

/** Fakes the API over a list that writes change, like the real one. */
function setup(initial: Contact[] = [maya, tom, hannah], routes: Routes = {}) {
  let rows = initial;
  const calls = fakeApi({
    'GET /api/contacts': () => rows,
    'GET /api/organizations': () => [
      organizationRow(),
      organizationRow({ id: 2, name: 'Atlas Financial' }),
    ],
    'POST /api/contacts': (body) => {
      const saved = contactRow({ id: 9, ...(body as Partial<Contact>) });
      rows = [...rows, saved];
      return contactDetail(saved);
    },
    'PUT /api/contacts/2': (body) => {
      const saved = contactRow({ ...(body as Partial<Contact>), id: 2 });
      rows = rows.map((row) => (row.id === 2 ? saved : row));
      return contactDetail(saved);
    },
    'DELETE /api/contacts/2': () => {
      rows = rows.filter((row) => row.id !== 2);
      return undefined;
    },
    'GET /api/contacts/2/delete-impact': () => deleteImpact({ activities: 6, deals: 2 }),
    ...routes,
  });
  return { calls, user: userEvent.setup() };
}

const shownNames = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent);

async function loaded() {
  await screen.findByRole('table', { name: 'Contacts' });
}

describe('ContactsPage', () => {
  it('lists every contact by name, with what we know about them', async () => {
    setup();
    renderPagesAt('/contacts');
    await loaded();

    expect(shownNames()).toEqual(['Hannah Becker', 'Maya Chen', 'Tom Okafor']);
    const mayaRow = screen.getByRole('row', { name: /Maya Chen/ });
    for (const text of [
      'Northwind Labs',
      'Head of Sales',
      'maya@northwind.example',
      '555 0100',
      'Qualified',
    ]) {
      expect(within(mayaRow).getByText(text)).toBeInTheDocument();
    }
  });

  it('shows a contact with no organization and no details as blank cells', async () => {
    setup([tom]);
    renderPagesAt('/contacts');
    await loaded();

    const cells = within(screen.getByRole('row', { name: /Tom Okafor/ })).getAllByRole('cell');
    expect(cells.map((cell) => cell.textContent)).toEqual([
      'Tom Okafor',
      '',
      '',
      '',
      '',
      'Lead',
      '',
    ]);
  });

  it('says it is loading until the contacts arrive', async () => {
    let answer!: (contacts: Contact[]) => void;
    setup([], {
      'GET /api/contacts': () => new Promise<Contact[]>((resolve) => (answer = resolve)),
    });
    renderPagesAt('/contacts');

    expect(screen.getByText('Loading contacts…')).toBeInTheDocument();
    answer([maya]);
    await loaded();
    expect(screen.queryByText('Loading contacts…')).not.toBeInTheDocument();
  });

  it("shows the server's message when the contacts can't be loaded", async () => {
    setup([], { 'GET /api/contacts': () => failure(500, 'The server had a problem.') });
    renderPagesAt('/contacts');

    expect(await screen.findByRole('alert')).toHaveTextContent('The server had a problem.');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('says so when there are no contacts yet', async () => {
    setup([]);
    renderPagesAt('/contacts');
    await loaded();

    expect(screen.getByText('Nothing here yet.')).toBeInTheDocument();
  });

  it('searches every text column, and clears the search', async () => {
    const { user } = setup();
    renderPagesAt('/contacts');
    await loaded();

    await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'ATLAS');
    expect(shownNames()).toEqual(['Hannah Becker']);

    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'nobody');
    expect(screen.getByText('No matches for “nobody”')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(shownNames()).toHaveLength(3);
  });

  it('sorts by a column, and reverses on a second click', async () => {
    const { user } = setup();
    renderPagesAt('/contacts');
    await loaded();

    await user.click(screen.getByRole('button', { name: /Organization/ }));
    expect(shownNames()).toEqual(['Tom Okafor', 'Hannah Becker', 'Maya Chen']);
    expect(screen.getByRole('columnheader', { name: /Organization/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );

    await user.click(screen.getByRole('button', { name: /Organization/ }));
    expect(shownNames()).toEqual(['Maya Chen', 'Hannah Becker', 'Tom Okafor']);
  });

  describe('the status filter', () => {
    it('counts each status, and shows only the one chosen', async () => {
      const { user } = setup([
        maya,
        tom,
        hannah,
        contactRow({ id: 5, name: 'Dan Whitaker', status: 'lead' }),
      ]);
      renderPagesAt('/contacts');
      await loaded();

      const filter = screen.getByRole('group', { name: 'Filter by status' });
      expect(within(filter).getByRole('button', { name: 'All 4' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      expect(within(filter).getByRole('button', { name: 'Lead 2' })).toBeInTheDocument();
      expect(within(filter).getByRole('button', { name: 'Qualified 1' })).toBeInTheDocument();
      expect(within(filter).getByRole('button', { name: 'Customer 1' })).toBeInTheDocument();

      await user.click(within(filter).getByRole('button', { name: 'Lead 2' }));
      expect(shownNames()).toEqual(['Dan Whitaker', 'Tom Okafor']);
      expect(within(filter).getByRole('button', { name: 'Lead 2' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      expect(within(filter).getByRole('button', { name: 'All 4' })).toHaveAttribute(
        'aria-pressed',
        'false',
      );

      await user.click(within(filter).getByRole('button', { name: 'All 4' }));
      expect(shownNames()).toHaveLength(4);
    });

    it('starts on the status in the address', async () => {
      setup();
      renderPagesAt('/contacts?status=customer');
      await loaded();

      expect(shownNames()).toEqual(['Hannah Becker']);
      expect(screen.getByRole('button', { name: 'Customer 1' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    it('still counts every status while one is chosen', async () => {
      setup();
      renderPagesAt('/contacts?status=customer');
      await loaded();

      expect(screen.getByRole('button', { name: 'All 3' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Qualified 1' })).toBeInTheDocument();
    });
  });

  describe('opening a contact', () => {
    it('opens the contact page from a click on the row', async () => {
      const { user } = setup([maya], { 'GET /api/contacts/2': () => contactDetail() });
      renderPagesAt('/contacts');
      await loaded();

      await user.click(screen.getByText('555 0100'));

      expect(
        await screen.findByRole('heading', { level: 1, name: /Maya Chen/ }),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Contacts/ })).toHaveAttribute('href', '/contacts');
    });

    it('opens it from the name too', async () => {
      const { user } = setup([maya], { 'GET /api/contacts/2': () => contactDetail() });
      renderPagesAt('/contacts');
      await loaded();

      await user.click(screen.getByRole('link', { name: 'Maya Chen' }));

      expect(
        await screen.findByRole('heading', { level: 1, name: /Maya Chen/ }),
      ).toBeInTheDocument();
    });
  });

  describe('adding a contact', () => {
    it('opens an empty form, saves it, and leaves the new row highlighted', async () => {
      const { user, calls } = setup();
      renderPagesAt('/contacts');
      await loaded();

      await user.click(screen.getByRole('button', { name: 'New contact' }));
      const dialog = screen.getByRole('dialog', { name: 'New contact' });
      await user.type(within(dialog).getByLabelText(/Name/), 'Priya Nair');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('Contact saved')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(shownNames()).toContain('Priya Nair');
      expect(screen.getByRole('row', { name: /Priya Nair/ })).toHaveClass('highlight');
      expect(calls.find((call) => call.method === 'POST')!.body).toMatchObject({
        name: 'Priya Nair',
        status: 'lead',
      });
    });

    it('leaves the table as it was when the form is cancelled', async () => {
      const { user, calls } = setup();
      renderPagesAt('/contacts');
      await loaded();

      await user.click(screen.getByRole('button', { name: 'New contact' }));
      await user.type(screen.getByLabelText(/Name/), 'Priya Nair');
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(shownNames()).toHaveLength(3);
      expect(calls.some((call) => call.method === 'POST')).toBe(false);
    });
  });

  describe('editing a contact', () => {
    it("opens the form with the contact's details, and shows the change without highlighting", async () => {
      const { user, calls } = setup();
      renderPagesAt('/contacts');
      await loaded();

      await user.click(screen.getByRole('button', { name: 'Edit Maya Chen' }));
      const dialog = screen.getByRole('dialog', { name: 'Edit contact' });
      expect(within(dialog).getByLabelText(/Name/)).toHaveValue('Maya Chen');
      expect(within(dialog).getByLabelText('Job title')).toHaveValue('Head of Sales');
      await user.clear(within(dialog).getByLabelText('Job title'));
      await user.type(within(dialog).getByLabelText('Job title'), 'VP Sales');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('VP Sales')).toBeInTheDocument();
      expect(screen.getByRole('row', { name: /Maya Chen/ })).not.toHaveClass('highlight');
      expect(calls.find((call) => call.method === 'PUT')!.body).toMatchObject({
        name: 'Maya Chen',
        job_title: 'VP Sales',
      });
    });

    it('does not open the contact page', async () => {
      const { user } = setup();
      renderPagesAt('/contacts');
      await loaded();

      await user.click(screen.getByRole('button', { name: 'Edit Maya Chen' }));

      expect(screen.getByRole('dialog', { name: 'Edit contact' })).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { level: 1, name: /Maya Chen/ }),
      ).not.toBeInTheDocument();
    });
  });

  describe('deleting a contact', () => {
    it('says what else will go, and removes the contact when confirmed', async () => {
      const { user, calls } = setup();
      renderPagesAt('/contacts');
      await loaded();

      await user.click(screen.getByRole('button', { name: 'Delete Maya Chen' }));
      const dialog = await screen.findByRole('alertdialog');
      expect(
        await within(dialog).findByText(
          'Delete Maya Chen? Their 6 activities will also be deleted. 2 deals will be kept, with no main contact.',
        ),
      ).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      expect(await screen.findByText('Contact deleted')).toBeInTheDocument();
      await waitFor(() => expect(shownNames()).toEqual(['Hannah Becker', 'Tom Okafor']));
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(
        calls.some((call) => call.method === 'DELETE' && call.path === '/api/contacts/2'),
      ).toBe(true);
    });

    it('keeps the contact when the question is cancelled', async () => {
      const { user, calls } = setup();
      renderPagesAt('/contacts');
      await loaded();

      await user.click(screen.getByRole('button', { name: 'Delete Maya Chen' }));
      await user.click(await screen.findByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(shownNames()).toHaveLength(3);
      expect(calls.some((call) => call.method === 'DELETE')).toBe(false);
    });

    it("shows the server's message in the question, and keeps the contact, when deleting fails", async () => {
      const { user } = setup([maya], {
        'DELETE /api/contacts/2': () => failure(500, 'The server had a problem.'),
      });
      renderPagesAt('/contacts');
      await loaded();

      await user.click(screen.getByRole('button', { name: 'Delete Maya Chen' }));
      const dialog = await screen.findByRole('alertdialog');
      await within(dialog).findByText(/^Delete Maya Chen\?/);
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'The server had a problem.',
      );
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(shownNames()).toEqual(['Maya Chen']);
    });
  });
});
