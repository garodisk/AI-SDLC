import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Activity } from '../../api/activities';
import type { ContactDetail } from '../../api/contacts';
import {
  contactDetail,
  deleteImpact,
  detailsList,
  organizationRow,
  pinToday,
  renderPagesAt,
} from '../../test/contactsorgs';
import { activity, deal } from '../../test/fixtures';
import { failure, fakeApi, type Routes } from '../../test/render';

const renewal = deal({
  id: 3,
  name: 'Annual renewal',
  stage: 'negotiation',
  value: 48500,
  close_date: '2027-01-31',
  contact_id: 2,
  contact_name: 'Maya Chen',
});
const latePilot = deal({
  id: 4,
  name: 'Pilot',
  stage: 'proposal',
  value: 12000,
  close_date: '2026-12-01',
  is_late: true,
  contact_id: 2,
  contact_name: 'Maya Chen',
});
const call = activity({
  id: 7,
  type: 'call',
  description: 'Called about the budget',
  occurred_at: '2026-12-20T09:00:00',
});
const stageMove = activity({
  id: 8,
  type: 'stage_change',
  contact_id: null,
  deal_id: 3,
  deal_name: 'Annual renewal',
  description: 'Moved from Proposal to Negotiation',
  occurred_at: '2026-12-22T10:00:00',
});

/** Fakes the API for contact 2, and keeps what the contact's edits and logged activities change. */
function setup(initial: ContactDetail = contactDetail(), routes: Routes = {}) {
  let contact = initial;
  const calls = fakeApi({
    'GET /api/contacts/2': () => contact,
    'GET /api/contacts': () => [],
    'GET /api/organizations': () => [organizationRow()],
    'PUT /api/contacts/2': (body) => {
      contact = { ...contact, ...(body as Partial<ContactDetail>) };
      return contact;
    },
    'POST /api/activities': (body) => {
      const logged = activity({ id: 20, ...(body as Partial<Activity>) });
      contact = { ...contact, timeline: [logged, ...contact.timeline] };
      return logged;
    },
    'DELETE /api/contacts/2': () => undefined,
    'GET /api/contacts/2/delete-impact': () => deleteImpact({ activities: 6, deals: 2 }),
    ...routes,
  });
  return { calls, user: userEvent.setup() };
}

async function openPage() {
  renderPagesAt('/contacts/2');
  await screen.findByRole('heading', { level: 1 });
}

const panel = (name: string) => screen.getByRole('region', { name });

describe('ContactPage', () => {
  pinToday();

  describe('the header', () => {
    it('shows the name with the status, and the job title at the organization', async () => {
      setup();
      await openPage();

      const heading = screen.getByRole('heading', { level: 1 });
      expect(heading).toHaveTextContent('Maya Chen');
      expect(heading).toHaveTextContent('Qualified');
      expect(screen.getByText('Head of Sales at Northwind Labs')).toBeInTheDocument();
    });

    it.each([
      ['only a job title', { organization_id: null, organization_name: null }, 'Head of Sales'],
      ['only an organization', { job_title: null }, 'Northwind Labs'],
    ])('shows what is known when there is %s', async (_case, fields, expected) => {
      setup(contactDetail(fields));
      await openPage();

      const header = within(screen.getByRole('banner'));
      expect(header.getByText(expected)).toBeInTheDocument();
      expect(header.queryByText(/ at /)).not.toBeInTheDocument();
    });

    it('has no line under the name when there is nothing to say', async () => {
      setup(contactDetail({ job_title: null, organization_id: null, organization_name: null }));
      await openPage();

      expect(screen.getByRole('banner')).not.toHaveTextContent(/ at |null|undefined/);
    });

    it('goes back to the contacts list', async () => {
      const { user } = setup();
      await openPage();

      await user.click(screen.getByRole('link', { name: /Contacts/ }));

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Contacts' }),
      ).toBeInTheDocument();
    });
  });

  describe('the details', () => {
    it('links to the organization, and to the email address', async () => {
      setup();
      await openPage();

      const details = within(panel('Details'));
      expect(details.getByRole('link', { name: 'Northwind Labs' })).toHaveAttribute(
        'href',
        '/organizations/1',
      );
      expect(details.getByRole('link', { name: 'maya@northwind.example' })).toHaveAttribute(
        'href',
        'mailto:maya@northwind.example',
      );
      expect(details.getByText('Head of Sales')).toBeInTheDocument();
      expect(details.getByText('555 0100')).toBeInTheDocument();
    });

    it('shows a dash for each detail that is missing', async () => {
      setup(
        contactDetail({
          organization_id: null,
          organization_name: null,
          job_title: null,
          email: null,
          phone: null,
        }),
      );
      await openPage();

      expect(within(panel('Details')).getAllByText('—')).toHaveLength(4);
    });

    it('shows who added the contact and who last changed it', async () => {
      setup(contactDetail({ added_by: 'Dan Whitaker', changed_by: 'Maya Chen' }));
      await openPage();

      expect(detailsList()).toMatchObject({
        'Added by': 'Dan Whitaker',
        'Last changed by': 'Maya Chen',
      });
    });

    it('says "Sample data" for a contact that came with the app', async () => {
      setup(contactDetail({ added_by: null, changed_by: null }));
      await openPage();

      expect(detailsList()).toMatchObject({
        'Added by': 'Sample data',
        'Last changed by': 'Sample data',
      });
    });
  });

  describe('the deals', () => {
    it('lists the deals they are the main contact on, with value, close date and stage', async () => {
      setup(contactDetail({ deals: [renewal] }));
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

    it('marks a late deal', async () => {
      setup(contactDetail({ deals: [renewal, latePilot] }));
      await openPage();

      const deals = within(panel('Deals'));
      const pilot = deals.getByRole('link', { name: 'Pilot' }).closest('li')!;
      expect(within(pilot).getByText('Late')).toBeInTheDocument();
      expect(deals.getAllByText('Late')).toHaveLength(1);
    });

    it('says so when they are not the main contact on any deal', async () => {
      setup();
      await openPage();

      expect(
        within(panel('Deals')).getByText('Not the main contact on any deals.'),
      ).toBeInTheDocument();
    });
  });

  describe('the timeline', () => {
    it("shows their activities and their deals' activities, newest first, with the deal linked", async () => {
      setup(contactDetail({ timeline: [stageMove, call] }));
      await openPage();

      const entries = within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole(
        'listitem',
      );
      expect(entries).toHaveLength(2);
      expect(entries[0]).toHaveTextContent('Moved from Proposal to Negotiation');
      expect(within(entries[0]).getByRole('link', { name: 'Annual renewal' })).toHaveAttribute(
        'href',
        '/deals/3',
      );
      expect(entries[1]).toHaveTextContent('Called about the budget');
      expect(entries[1]).toHaveTextContent('3 days ago');
    });

    it('shows who added each entry, or "Sample data"', async () => {
      const bySomeone = activity({ ...call, id: 9, added_by: 'Dan Whitaker' });
      setup(contactDetail({ timeline: [bySomeone, stageMove] }));
      await openPage();

      const [added, sample] = within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole(
        'listitem',
      );
      expect(added).toHaveTextContent('Dan Whitaker');
      expect(sample).toHaveTextContent('Sample data');
    });

    it('says so when nothing has been logged yet', async () => {
      setup();
      await openPage();

      expect(
        screen.getByText('Nothing logged yet. Log a note, call or email above.'),
      ).toBeInTheDocument();
    });

    it('logs a note on this contact, and shows it in the timeline', async () => {
      const { user, calls } = setup();
      await openPage();

      const form = screen.getByRole('form', { name: 'Log activity' });
      await user.type(within(form).getByLabelText(/Description/), 'Sent the proposal');
      await user.click(within(form).getByRole('button', { name: 'Log' }));

      expect(await screen.findByText('Sent the proposal')).toBeInTheDocument();
      expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({
        type: 'note',
        description: 'Sent the proposal',
        contact_id: 2,
        deal_id: null,
      });
    });
  });

  describe('loading', () => {
    it('says it is loading until the contact arrives', async () => {
      let answer!: (contact: ContactDetail) => void;
      setup(contactDetail(), {
        'GET /api/contacts/2': () => new Promise<ContactDetail>((resolve) => (answer = resolve)),
      });
      renderPagesAt('/contacts/2');

      expect(screen.getByText('Loading the contact…')).toBeInTheDocument();
      answer(contactDetail());
      expect(
        await screen.findByRole('heading', { level: 1, name: /Maya Chen/ }),
      ).toBeInTheDocument();
    });

    it("says so, with a way back, when the contact doesn't exist", async () => {
      setup(contactDetail(), {
        'GET /api/contacts/2': () => failure(404, "That contact doesn't exist."),
      });
      renderPagesAt('/contacts/2');

      expect(await screen.findByRole('alert')).toHaveTextContent("That contact doesn't exist.");
      expect(screen.getByRole('link', { name: /Contacts/ })).toHaveAttribute('href', '/contacts');
      expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    });
  });

  describe('editing', () => {
    it('opens the form with their details, and shows the change when saved', async () => {
      const { user, calls } = setup();
      await openPage();

      await user.click(screen.getByRole('button', { name: 'Edit' }));
      const dialog = screen.getByRole('dialog', { name: 'Edit contact' });
      expect(within(dialog).getByLabelText(/Name/)).toHaveValue('Maya Chen');
      expect(within(dialog).getByLabelText(/Status/)).toHaveValue('qualified');
      await user.clear(within(dialog).getByLabelText(/Name/));
      await user.type(within(dialog).getByLabelText(/Name/), 'Maya Chen-Ito');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      expect(
        await screen.findByRole('heading', { level: 1, name: /Maya Chen-Ito/ }),
      ).toBeInTheDocument();
      expect(await screen.findByText('Contact saved')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({
        name: 'Maya Chen-Ito',
        organization_id: 1,
      });
    });

    it('keeps the form open with the unsaved change when the server refuses it', async () => {
      const { user } = setup(contactDetail(), {
        'PUT /api/contacts/2': () => failure(422, 'That email is already used.'),
      });
      await openPage();

      await user.click(screen.getByRole('button', { name: 'Edit' }));
      await user.type(screen.getByLabelText('Phone'), '1');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('That email is already used.');
      expect(screen.getByRole('dialog', { name: 'Edit contact' })).toBeInTheDocument();
      expect(screen.getByLabelText('Phone')).toHaveValue('555 01001');
    });

    it('leaves the contact alone when the form is cancelled', async () => {
      const { user, calls } = setup();
      await openPage();

      await user.click(screen.getByRole('button', { name: 'Edit' }));
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    });
  });

  describe('deleting', () => {
    it('says what else will go, deletes on confirmation, and returns to the list', async () => {
      const { user, calls } = setup();
      await openPage();

      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('alertdialog');
      expect(
        await within(dialog).findByText(
          'Delete Maya Chen? Their 6 activities will also be deleted. 2 deals will be kept, with no main contact.',
        ),
      ).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Contacts' }),
      ).toBeInTheDocument();
      expect(await screen.findByText('Contact deleted')).toBeInTheDocument();
      expect(calls.some((c) => c.method === 'DELETE' && c.path === '/api/contacts/2')).toBe(true);
    });

    it('stays on the contact, and says why, when the server refuses', async () => {
      const { user } = setup(contactDetail(), {
        'DELETE /api/contacts/2': () => failure(500, 'The server had a problem.'),
      });
      await openPage();

      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('alertdialog');
      await within(dialog).findByText(/^Delete Maya Chen\?/);
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'The server had a problem.',
      );
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(screen.getByRole('heading', { level: 1, name: /Maya Chen/ })).toBeInTheDocument();
    });

    it('keeps the contact when the question is cancelled', async () => {
      const { user, calls } = setup();
      await openPage();

      await user.click(screen.getByRole('button', { name: 'Delete' }));
      await user.click(await screen.findByRole('button', { name: 'Cancel' }));

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(screen.getByRole('heading', { level: 1, name: /Maya Chen/ })).toBeInTheDocument();
      expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    });
  });
});
