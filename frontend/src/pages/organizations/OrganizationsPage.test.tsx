import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Organization } from '../../api/organizations';
import {
  deleteImpact,
  organizationDetail,
  organizationRow,
  renderPagesAt,
} from '../../test/contactsorgs';
import { failure, fakeApi, type Routes } from '../../test/render';

const northwind = organizationRow();
const atlas = organizationRow({
  id: 2,
  name: 'Atlas Financial',
  website: 'http://atlas.example',
  industry: 'Financial services',
  contact_count: 4,
  open_deal_count: 3,
  open_value: 48500,
});
const bluestem = organizationRow({
  id: 3,
  name: 'Bluestem',
  website: null,
  industry: null,
  contact_count: 0,
  open_deal_count: 0,
  open_value: 0,
});

/** Fakes the API over a list that writes change, like the real one. */
function setup(initial: Organization[] = [northwind, atlas, bluestem], routes: Routes = {}) {
  let rows = initial;
  const calls = fakeApi({
    'GET /api/organizations': () => rows,
    'POST /api/organizations': (body) => {
      const saved = organizationRow({ id: 9, ...(body as Partial<Organization>) });
      rows = [...rows, saved];
      return organizationDetail(saved);
    },
    'PUT /api/organizations/1': (body) => {
      const saved = organizationRow({ ...(body as Partial<Organization>), id: 1 });
      rows = rows.map((row) => (row.id === 1 ? saved : row));
      return organizationDetail(saved);
    },
    'DELETE /api/organizations/1': () => {
      rows = rows.filter((row) => row.id !== 1);
      return undefined;
    },
    'GET /api/organizations/1/delete-impact': () =>
      deleteImpact({ contacts: 4, deals: 3, activities: 14 }),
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
  await screen.findByRole('table', { name: 'Organizations' });
}

describe('OrganizationsPage', () => {
  it('lists every organization by name, with its industry, website, contacts and deals', async () => {
    setup();
    renderPagesAt('/organizations');
    await loaded();

    expect(shownNames()).toEqual(['Atlas Financial', 'Bluestem', 'Northwind Labs']);
    const row = screen.getByRole('row', { name: /Atlas Financial/ });
    expect(within(row).getByText('Financial services')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'atlas.example' })).toHaveAttribute(
      'href',
      'http://atlas.example',
    );
    expect(within(row).getByText('4')).toBeInTheDocument();
    expect(within(row).getByText('3')).toBeInTheDocument();
    expect(within(row).getByText('$48,500')).toBeInTheDocument();
  });

  it('opens a website in a new tab without opening the organization', async () => {
    const { user } = setup();
    renderPagesAt('/organizations');
    await loaded();

    const link = screen.getByRole('link', { name: 'northwind.example' });
    expect(link).toHaveAttribute('target', '_blank');
    await user.click(link);

    expect(screen.getByRole('table', { name: 'Organizations' })).toBeInTheDocument();
  });

  it('leaves the industry and website blank when an organization has none', async () => {
    setup([bluestem]);
    renderPagesAt('/organizations');
    await loaded();

    const cells = within(screen.getByRole('row', { name: /Bluestem/ })).getAllByRole('cell');
    expect(cells.map((cell) => cell.textContent)).toEqual(['Bluestem', '', '', '0', '0', '$0', '']);
  });

  it('says it is loading until the organizations arrive', async () => {
    let answer!: (organizations: Organization[]) => void;
    setup([], {
      'GET /api/organizations': () => new Promise<Organization[]>((resolve) => (answer = resolve)),
    });
    renderPagesAt('/organizations');

    expect(screen.getByText('Loading organizations…')).toBeInTheDocument();
    answer([northwind]);
    await loaded();
    expect(screen.queryByText('Loading organizations…')).not.toBeInTheDocument();
  });

  it("shows the server's message when the organizations can't be loaded", async () => {
    setup([], { 'GET /api/organizations': () => failure(500, 'The server had a problem.') });
    renderPagesAt('/organizations');

    expect(await screen.findByRole('alert')).toHaveTextContent('The server had a problem.');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('says so when there are no organizations yet', async () => {
    setup([]);
    renderPagesAt('/organizations');
    await loaded();

    expect(screen.getByText('Nothing here yet.')).toBeInTheDocument();
  });

  it('searches the text columns, and clears the search', async () => {
    const { user } = setup();
    renderPagesAt('/organizations');
    await loaded();

    await user.type(screen.getByRole('searchbox', { name: 'Search organizations' }), 'FINANCIAL');
    expect(shownNames()).toEqual(['Atlas Financial']);

    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'nobody');
    expect(screen.getByText('No matches for “nobody”')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(shownNames()).toHaveLength(3);
  });

  it('sorts the open value as a number, and reverses on a second click', async () => {
    const { user } = setup();
    renderPagesAt('/organizations');
    await loaded();

    await user.click(screen.getByRole('button', { name: /Open value/ }));
    expect(shownNames()).toEqual(['Bluestem', 'Northwind Labs', 'Atlas Financial']);

    await user.click(screen.getByRole('button', { name: /Open value/ }));
    expect(shownNames()).toEqual(['Atlas Financial', 'Northwind Labs', 'Bluestem']);
  });

  it('opens the organization page from a click on the row', async () => {
    const { user } = setup([northwind], {
      'GET /api/organizations/1': () => organizationDetail(),
    });
    renderPagesAt('/organizations');
    await loaded();

    await user.click(screen.getByText('Software'));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Northwind Labs' }),
    ).toBeInTheDocument();
  });

  describe('adding an organization', () => {
    it('opens an empty form, saves it, and leaves the new row highlighted', async () => {
      const { user, calls } = setup();
      renderPagesAt('/organizations');
      await loaded();

      await user.click(screen.getByRole('button', { name: 'New organization' }));
      const dialog = screen.getByRole('dialog', { name: 'New organization' });
      await user.type(within(dialog).getByLabelText(/Name/), 'Cedar Logistics');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('Organization saved')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(shownNames()).toContain('Cedar Logistics');
      expect(screen.getByRole('row', { name: /Cedar Logistics/ })).toHaveClass('highlight');
      expect(calls.find((call) => call.method === 'POST')!.body).toMatchObject({
        name: 'Cedar Logistics',
      });
    });

    it('leaves the table as it was when the form is cancelled', async () => {
      const { user, calls } = setup();
      renderPagesAt('/organizations');
      await loaded();

      await user.click(screen.getByRole('button', { name: 'New organization' }));
      await user.type(screen.getByLabelText(/Name/), 'Cedar Logistics');
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(shownNames()).toHaveLength(3);
      expect(calls.some((call) => call.method === 'POST')).toBe(false);
    });
  });

  describe('editing an organization', () => {
    it("opens the form with the organization's details, and shows the change without highlighting", async () => {
      const { user, calls } = setup();
      renderPagesAt('/organizations');
      await loaded();

      await user.click(screen.getByRole('button', { name: 'Edit Northwind Labs' }));
      const dialog = screen.getByRole('dialog', { name: 'Edit organization' });
      expect(within(dialog).getByLabelText(/Name/)).toHaveValue('Northwind Labs');
      expect(within(dialog).getByLabelText('Industry')).toHaveValue('Software');
      await user.selectOptions(within(dialog).getByLabelText('Industry'), 'Retail');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('Retail')).toBeInTheDocument();
      expect(screen.getByRole('row', { name: /Northwind Labs/ })).not.toHaveClass('highlight');
      expect(calls.find((call) => call.method === 'PUT')!.body).toMatchObject({
        name: 'Northwind Labs',
        industry: 'Retail',
        website: 'https://northwind.example',
      });
    });

    it('does not open the organization page', async () => {
      const { user } = setup();
      renderPagesAt('/organizations');
      await loaded();

      await user.click(screen.getByRole('button', { name: 'Edit Northwind Labs' }));

      expect(screen.getByRole('dialog', { name: 'Edit organization' })).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { level: 1, name: 'Northwind Labs' }),
      ).not.toBeInTheDocument();
    });
  });

  describe('deleting an organization', () => {
    it('says what else will go, and removes the organization when confirmed', async () => {
      const { user, calls } = setup();
      renderPagesAt('/organizations');
      await loaded();

      await user.click(screen.getByRole('button', { name: 'Delete Northwind Labs' }));
      const dialog = await screen.findByRole('alertdialog');
      expect(
        await within(dialog).findByText(
          'Delete Northwind Labs? Its 3 deals and their 14 activities will also be deleted. Its 4 contacts will be kept, with no organization.',
        ),
      ).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      expect(await screen.findByText('Organization deleted')).toBeInTheDocument();
      await waitFor(() => expect(shownNames()).toEqual(['Atlas Financial', 'Bluestem']));
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(
        calls.some((call) => call.method === 'DELETE' && call.path === '/api/organizations/1'),
      ).toBe(true);
    });

    it('keeps the organization when the question is cancelled', async () => {
      const { user, calls } = setup();
      renderPagesAt('/organizations');
      await loaded();

      await user.click(screen.getByRole('button', { name: 'Delete Northwind Labs' }));
      await user.click(await screen.findByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(shownNames()).toHaveLength(3);
      expect(calls.some((call) => call.method === 'DELETE')).toBe(false);
    });

    it("shows the server's message in the question, and keeps the organization, when deleting fails", async () => {
      const { user } = setup([northwind], {
        'DELETE /api/organizations/1': () => failure(500, 'The server had a problem.'),
      });
      renderPagesAt('/organizations');
      await loaded();

      await user.click(screen.getByRole('button', { name: 'Delete Northwind Labs' }));
      const dialog = await screen.findByRole('alertdialog');
      await within(dialog).findByText(/^Delete Northwind Labs\?/);
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'The server had a problem.',
      );
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(shownNames()).toEqual(['Northwind Labs']);
    });
  });
});
