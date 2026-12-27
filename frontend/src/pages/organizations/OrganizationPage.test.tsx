import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Contact } from '../../api/contacts';
import type { Deal } from '../../api/deals';
import type { OrganizationDetail } from '../../api/organizations';
import {
  contactDetail,
  contactRow,
  deleteImpact,
  detailsList,
  organizationDetail,
  organizationRow,
  pinToday,
  renderPagesAt,
} from '../../test/contactsorgs';
import { deal } from '../../test/fixtures';
import { failure, fakeApi, type Routes } from '../../test/render';

const maya = contactRow();
const dan = contactRow({ id: 3, name: 'Dan Whitaker', job_title: null, status: 'lead' });
const renewal = deal({
  id: 3,
  name: 'Annual renewal',
  stage: 'negotiation',
  value: 48500,
  close_date: '2027-01-31',
});
const latePilot = deal({
  id: 4,
  name: 'Pilot',
  stage: 'proposal',
  value: 12000,
  close_date: '2026-12-01',
  is_late: true,
});

/** Fakes the API for organization 1, and keeps the contacts and deals added to it. */
function setup(initial: OrganizationDetail = organizationDetail(), routes: Routes = {}) {
  let organization = initial;
  const calls = fakeApi({
    'GET /api/organizations/1': () => organization,
    'GET /api/organizations': () => [organizationRow()],
    'GET /api/contacts': () => organization.contacts,
    'PUT /api/organizations/1': (body) => {
      organization = { ...organization, ...(body as Partial<OrganizationDetail>) };
      return organization;
    },
    'POST /api/contacts': (body) => {
      const saved = contactRow({ id: 30, ...(body as Partial<Contact>) });
      organization = { ...organization, contacts: [...organization.contacts, saved] };
      return contactDetail(saved);
    },
    'POST /api/deals': (body) => {
      const saved = deal({ id: 40, ...(body as Partial<Deal>) });
      organization = { ...organization, deals: [...organization.deals, saved] };
      return { ...saved, timeline: [] };
    },
    'DELETE /api/organizations/1': () => undefined,
    'GET /api/organizations/1/delete-impact': () =>
      deleteImpact({ contacts: 4, deals: 3, activities: 14 }),
    ...routes,
  });
  return { calls, user: userEvent.setup() };
}

async function openPage() {
  renderPagesAt('/organizations/1');
  await screen.findByRole('heading', { level: 1 });
}

const panel = (name: string) => screen.getByRole('region', { name });

describe('OrganizationPage', () => {
  pinToday();

  describe('the header', () => {
    it('shows the name, with the industry under it', async () => {
      setup();
      await openPage();

      const header = within(screen.getByRole('banner'));
      expect(header.getByRole('heading', { level: 1, name: 'Northwind Labs' })).toBeInTheDocument();
      expect(header.getByText('Software')).toBeInTheDocument();
    });

    it('has no line under the name when the industry is not set', async () => {
      setup(organizationDetail({ industry: null }));
      await openPage();

      expect(screen.getByRole('banner')).not.toHaveTextContent(/Software|null|undefined/);
    });

    it('goes back to the organizations list', async () => {
      const { user } = setup();
      await openPage();

      await user.click(screen.getByRole('link', { name: /Organizations/ }));

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Organizations' }),
      ).toBeInTheDocument();
    });
  });

  describe('the details', () => {
    it('links to the website without its protocol, and shows the industry and notes', async () => {
      setup(organizationDetail({ notes: 'Prefers email.\nRenews every January.' }));
      await openPage();

      const details = within(panel('Details'));
      const website = details.getByRole('link', { name: 'northwind.example' });
      expect(website).toHaveAttribute('href', 'https://northwind.example');
      expect(website).toHaveAttribute('target', '_blank');
      expect(details.getByText('Software')).toBeInTheDocument();
      expect(details.getByText(/Prefers email\./)).toHaveTextContent('Renews every January.');
    });

    it('shows a plain http website the same way', async () => {
      setup(organizationDetail({ website: 'http://northwind.example/about' }));
      await openPage();

      expect(
        within(panel('Details')).getByRole('link', { name: 'northwind.example/about' }),
      ).toHaveAttribute('href', 'http://northwind.example/about');
    });

    it('shows a dash for each detail that is missing', async () => {
      setup(organizationDetail({ website: null, industry: null, notes: null }));
      await openPage();

      expect(within(panel('Details')).getAllByText('—')).toHaveLength(3);
    });

    it('shows who added the organization and who last changed it', async () => {
      setup(organizationDetail({ added_by: 'Maya Chen', changed_by: 'Dan Whitaker' }));
      await openPage();

      expect(detailsList()).toMatchObject({
        'Added by': 'Maya Chen',
        'Last changed by': 'Dan Whitaker',
      });
    });

    it('says "Sample data" for an organization that came with the app', async () => {
      setup(organizationDetail({ added_by: null, changed_by: null }));
      await openPage();

      expect(detailsList()).toMatchObject({
        'Added by': 'Sample data',
        'Last changed by': 'Sample data',
      });
    });
  });

  describe('the contacts', () => {
    it('lists them with their job title and status, linked to their pages', async () => {
      setup(organizationDetail({ contacts: [maya, dan] }));
      await openPage();

      const contacts = within(panel('Contacts'));
      const row = contacts.getByRole('link', { name: 'Maya Chen' }).closest('li')!;
      expect(contacts.getByRole('link', { name: 'Maya Chen' })).toHaveAttribute(
        'href',
        '/contacts/2',
      );
      expect(within(row).getByText('Head of Sales')).toBeInTheDocument();
      expect(within(row).getByText('Qualified')).toBeInTheDocument();
      expect(contacts.getByRole('link', { name: 'Dan Whitaker' })).toHaveAttribute(
        'href',
        '/contacts/3',
      );
      expect(contacts.getByText('2')).toBeInTheDocument();
    });

    it('says so when there are none', async () => {
      setup();
      await openPage();

      expect(within(panel('Contacts')).getByText('No contacts yet.')).toBeInTheDocument();
    });

    it('adds a contact in this organization, and lists it', async () => {
      const { user, calls } = setup();
      await openPage();

      await user.click(screen.getByRole('button', { name: 'Add contact' }));
      const dialog = screen.getByRole('dialog', { name: 'New contact' });
      await waitFor(() =>
        expect(within(dialog).getByRole('combobox', { name: 'Organization' })).toHaveTextContent(
          'Northwind Labs',
        ),
      );
      await user.type(within(dialog).getByLabelText(/Name/), 'Priya Nair');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      expect(
        await within(panel('Contacts')).findByRole('link', { name: 'Priya Nair' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(calls.find((call) => call.method === 'POST')!.body).toMatchObject({
        name: 'Priya Nair',
        organization_id: 1,
      });
    });

    it('does not add one when the form is cancelled', async () => {
      const { user, calls } = setup();
      await openPage();

      await user.click(screen.getByRole('button', { name: 'Add contact' }));
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(calls.some((call) => call.method === 'POST')).toBe(false);
    });
  });

  describe('the deals', () => {
    it('lists them with value, close date and stage, linked to their pages', async () => {
      setup(organizationDetail({ deals: [renewal] }));
      await openPage();

      const deals = within(panel('Deals'));
      expect(deals.getByRole('link', { name: 'Annual renewal' })).toHaveAttribute(
        'href',
        '/deals/3',
      );
      expect(deals.getByText('$48,500')).toBeInTheDocument();
      expect(deals.getByText(/31 Jan 2027/)).toBeInTheDocument();
      expect(deals.getByText('Negotiation')).toBeInTheDocument();
      expect(deals.getByText('1')).toBeInTheDocument();
      expect(deals.queryByText('Late')).not.toBeInTheDocument();
    });

    it('marks a late deal, and its close date', async () => {
      setup(organizationDetail({ deals: [renewal, latePilot] }));
      await openPage();

      const deals = within(panel('Deals'));
      const pilot = deals.getByRole('link', { name: 'Pilot' }).closest('li')!;
      expect(within(pilot).getByText('Late')).toBeInTheDocument();
      expect(within(pilot).getByText('1 Dec 2026')).toBeInTheDocument();
      expect(deals.getAllByText('Late')).toHaveLength(1);
    });

    it('says so when there are none', async () => {
      setup();
      await openPage();

      expect(within(panel('Deals')).getByText('No deals yet.')).toBeInTheDocument();
    });

    it('adds a deal in this organization, and lists it', async () => {
      const { user, calls } = setup();
      await openPage();

      await user.click(screen.getByRole('button', { name: 'Add deal' }));
      const dialog = screen.getByRole('dialog', { name: 'New deal' });
      expect(within(dialog).getByRole('combobox', { name: 'Organization' })).toHaveTextContent(
        'Northwind Labs',
      );
      await user.type(within(dialog).getByLabelText(/Name/), 'Expansion');
      await user.type(within(dialog).getByLabelText(/Value/), '25000');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      expect(
        await within(panel('Deals')).findByRole('link', { name: 'Expansion' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(calls.find((call) => call.method === 'POST')!.body).toMatchObject({
        name: 'Expansion',
        organization_id: 1,
        value: 25000,
      });
    });

    it('does not add one when the form is cancelled', async () => {
      const { user, calls } = setup();
      await openPage();

      await user.click(screen.getByRole('button', { name: 'Add deal' }));
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(calls.some((call) => call.method === 'POST')).toBe(false);
    });
  });

  describe('loading', () => {
    it('says it is loading until the organization arrives', async () => {
      let answer!: (organization: OrganizationDetail) => void;
      setup(organizationDetail(), {
        'GET /api/organizations/1': () =>
          new Promise<OrganizationDetail>((resolve) => (answer = resolve)),
      });
      renderPagesAt('/organizations/1');

      expect(screen.getByText('Loading the organization…')).toBeInTheDocument();
      answer(organizationDetail());
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Northwind Labs' }),
      ).toBeInTheDocument();
    });

    it("says so, with a way back, when the organization doesn't exist", async () => {
      setup(organizationDetail(), {
        'GET /api/organizations/1': () => failure(404, "That organization doesn't exist."),
      });
      renderPagesAt('/organizations/1');

      expect(await screen.findByRole('alert')).toHaveTextContent(
        "That organization doesn't exist.",
      );
      expect(screen.getByRole('link', { name: /Organizations/ })).toHaveAttribute(
        'href',
        '/organizations',
      );
      expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    });
  });

  describe('editing', () => {
    it('opens the form with its details, and shows the change when saved', async () => {
      const { user, calls } = setup();
      await openPage();

      await user.click(screen.getByRole('button', { name: 'Edit' }));
      const dialog = screen.getByRole('dialog', { name: 'Edit organization' });
      expect(within(dialog).getByLabelText(/Name/)).toHaveValue('Northwind Labs');
      expect(within(dialog).getByLabelText('Website')).toHaveValue('https://northwind.example');
      await user.clear(within(dialog).getByLabelText(/Name/));
      await user.type(within(dialog).getByLabelText(/Name/), 'Northwind Group');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Northwind Group' }),
      ).toBeInTheDocument();
      expect(await screen.findByText('Organization saved')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(calls.find((call) => call.method === 'PUT')!.body).toMatchObject({
        name: 'Northwind Group',
        industry: 'Software',
      });
    });

    it('keeps the form open when the server refuses the change', async () => {
      const { user } = setup(organizationDetail(), {
        'PUT /api/organizations/1': () => failure(422, 'That name is taken.'),
      });
      await openPage();

      await user.click(screen.getByRole('button', { name: 'Edit' }));
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('That name is taken.');
      expect(screen.getByRole('dialog', { name: 'Edit organization' })).toBeInTheDocument();
    });
  });

  describe('deleting', () => {
    it('says what else will go, deletes on confirmation, and returns to the list', async () => {
      const { user, calls } = setup(organizationDetail(), { 'GET /api/organizations': () => [] });
      await openPage();

      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('alertdialog');
      expect(
        await within(dialog).findByText(
          'Delete Northwind Labs? Its 3 deals and their 14 activities will also be deleted. Its 4 contacts will be kept, with no organization.',
        ),
      ).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Organizations' }),
      ).toBeInTheDocument();
      expect(await screen.findByText('Organization deleted')).toBeInTheDocument();
      expect(
        calls.some((call) => call.method === 'DELETE' && call.path === '/api/organizations/1'),
      ).toBe(true);
    });

    it('stays on the organization, and says why, when the server refuses', async () => {
      const { user } = setup(organizationDetail(), {
        'DELETE /api/organizations/1': () => failure(500, 'The server had a problem.'),
      });
      await openPage();

      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('alertdialog');
      await within(dialog).findByText(/^Delete Northwind Labs\?/);
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'The server had a problem.',
      );
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(screen.getByRole('heading', { level: 1, name: 'Northwind Labs' })).toBeInTheDocument();
    });

    it('keeps the organization when the question is cancelled', async () => {
      const { user, calls } = setup();
      await openPage();

      await user.click(screen.getByRole('button', { name: 'Delete' }));
      await user.click(await screen.findByRole('button', { name: 'Cancel' }));

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(screen.getByRole('heading', { level: 1, name: 'Northwind Labs' })).toBeInTheDocument();
      expect(calls.some((call) => call.method === 'DELETE')).toBe(false);
    });
  });
});
