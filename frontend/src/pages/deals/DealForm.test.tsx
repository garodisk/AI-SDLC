import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import type { Deal, DealDetail } from '../../api/deals';
import { deal } from '../../test/fixtures';
import { failure, fakeApi, renderWithApp, type Routes } from '../../test/render';
import { DealForm } from './DealForm';

const organizations = [
  {
    id: 1,
    name: 'Northwind Labs',
    website: null,
    industry: null,
    notes: null,
    contact_count: 2,
    open_deal_count: 0,
    open_value: 0,
    created_at: '',
    updated_at: '',
  },
  {
    id: 2,
    name: 'Atlas Financial',
    website: null,
    industry: null,
    notes: null,
    contact_count: 1,
    open_deal_count: 0,
    open_value: 0,
    created_at: '',
    updated_at: '',
  },
];
const contact = (id: number, name: string, organization_id: number) => ({
  id,
  name,
  organization_id,
  organization_name: '',
  email: null,
  phone: null,
  job_title: null,
  status: 'lead',
  created_at: '',
  updated_at: '',
});
const contacts = [
  contact(11, 'Maya Chen', 1),
  contact(12, 'Dan Whitaker', 1),
  contact(21, 'Hannah Becker', 2),
];

function setup(routes: Routes = {}) {
  const calls = fakeApi({
    'GET /api/organizations': () => organizations,
    'GET /api/contacts': () => contacts,
    'POST /api/deals': (body) => ({ id: 99, ...(body as object), timeline: [] }),
    ...routes,
  });
  const onClose = vi.fn();
  renderWithApp(<DealForm organizationId={1} onClose={onClose} />);
  return { calls, onClose, user: userEvent.setup() };
}

describe('DealForm', () => {
  it('opens with the cursor in the Name field', () => {
    setup();
    expect(screen.getByLabelText(/Name/)).toHaveFocus();
  });

  it('keeps a main contact who has since moved to another organization', async () => {
    // Hannah now works at Atlas, but this Northwind deal keeps her (concern 8).
    const existing = deal({
      id: 50,
      organization_id: 1,
      contact_id: 21,
      contact_name: 'Hannah Becker',
    });
    const bluestem = { ...organizations[0], id: 3, name: 'Bluestem Bank' };
    fakeApi({
      'GET /api/organizations': () => [...organizations, bluestem],
      'GET /api/contacts': () => contacts,
    });
    renderWithApp(<DealForm deal={existing} onClose={vi.fn()} />);
    const user = userEvent.setup();

    const picker = screen.getByRole('combobox', { name: 'Main contact' });
    await waitFor(() => expect(picker).toHaveTextContent('Hannah Becker'));

    // Choosing an organization she doesn't work at clears her.
    await user.click(screen.getByRole('combobox', { name: 'Organization' }));
    await user.click(await screen.findByRole('option', { name: 'Bluestem Bank' }));
    expect(picker).toHaveTextContent('No main contact');
  });

  it("lists only the chosen organization's contacts", async () => {
    const { user } = setup();
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent(
        'Northwind Labs',
      ),
    );
    await user.click(screen.getByRole('combobox', { name: 'Main contact' }));
    expect(await screen.findByRole('option', { name: 'Maya Chen' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Dan Whitaker' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Hannah Becker' })).not.toBeInTheDocument();
  });

  it('refills the probability when the stage changes, and locks it for Won and Lost', async () => {
    const { user } = setup();
    const probability = screen.getByLabelText(/Probability of close/);
    expect(probability).toHaveValue(10);
    await user.selectOptions(screen.getByLabelText(/Stage/), 'proposal');
    expect(probability).toHaveValue(50);
    await user.clear(probability);
    await user.type(probability, '65');
    await user.selectOptions(screen.getByLabelText(/Stage/), 'negotiation');
    expect(probability).toHaveValue(75);
    await user.selectOptions(screen.getByLabelText(/Stage/), 'won');
    expect(probability).toHaveValue(100);
    expect(probability).toBeDisabled();
    await user.selectOptions(screen.getByLabelText(/Stage/), 'lost');
    expect(probability).toHaveValue(0);
  });

  it('shows required-field errors under their fields', async () => {
    const { user, calls } = setup();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter a name.')).toBeInTheDocument();
    expect(screen.getByText('Enter the value in whole dollars.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Name/)).toHaveAttribute('aria-invalid', 'true');
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('sends a probability only when one was typed', async () => {
    const { user, calls, onClose } = setup();
    await user.type(screen.getByLabelText(/Name/), 'Rollout');
    await user.type(screen.getByLabelText(/Value/), '48500');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const sent = calls.find((c) => c.method === 'POST')!.body as Record<string, unknown>;
    expect(sent).toMatchObject({ name: 'Rollout', organization_id: 1, stage: 'new', value: 48500 });
    expect(sent).not.toHaveProperty('probability');
  });

  it('sends the probability the user typed', async () => {
    const { user, calls, onClose } = setup();
    await user.type(screen.getByLabelText(/Name/), 'Rollout');
    await user.type(screen.getByLabelText(/Value/), '48500');
    await user.clear(screen.getByLabelText(/Probability of close/));
    await user.type(screen.getByLabelText(/Probability of close/), '65');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ probability: 65 });
  });

  it('asks for the organization before offering contacts', async () => {
    fakeApi({ 'GET /api/organizations': () => organizations, 'GET /api/contacts': () => contacts });
    renderWithApp(<DealForm onClose={vi.fn()} />);
    const user = userEvent.setup();

    expect(screen.getByRole('combobox', { name: 'Main contact' })).toBeDisabled();
    expect(screen.getByText('Choose the organization first.')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Organization' }));
    await user.click(await screen.findByRole('option', { name: 'Atlas Financial' }));
    expect(screen.getByRole('combobox', { name: 'Main contact' })).toBeEnabled();
    expect(screen.queryByText('Choose the organization first.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Main contact' }));
    expect(await screen.findByRole('option', { name: 'Hannah Becker' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Maya Chen' })).not.toBeInTheDocument();
  });

  it('says when the chosen organization has no contacts yet', async () => {
    const bluestem = { ...organizations[0], id: 3, name: 'Bluestem Bank' };
    fakeApi({
      'GET /api/organizations': () => [...organizations, bluestem],
      'GET /api/contacts': () => contacts,
    });
    renderWithApp(<DealForm organizationId={3} onClose={vi.fn()} />);
    expect(await screen.findByText('This organization has no contacts yet.')).toBeInTheDocument();
  });

  it('offers the contacts once they arrive, when the organization was chosen before they did', async () => {
    let arrive!: (all: typeof contacts) => void;
    fakeApi({
      'GET /api/organizations': () => organizations,
      'GET /api/contacts': () => new Promise((resolve) => (arrive = resolve)),
    });
    renderWithApp(<DealForm onClose={vi.fn()} />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('combobox', { name: 'Organization' }));
    await user.click(await screen.findByRole('option', { name: 'Atlas Financial' }));
    expect(screen.getByText('This organization has no contacts yet.')).toBeInTheDocument();

    arrive(contacts);
    await user.click(screen.getByRole('combobox', { name: 'Main contact' }));
    expect(await screen.findByRole('option', { name: 'Hannah Becker' })).toBeInTheDocument();
  });

  it("starts an edit with the deal's own details", () => {
    const existing = deal({
      name: 'Analytics rollout',
      value: 48500,
      stage: 'proposal',
      probability: 60,
    });
    fakeApi({ 'GET /api/organizations': () => organizations, 'GET /api/contacts': () => contacts });
    renderWithApp(<DealForm deal={existing} onClose={vi.fn()} />);
    expect(screen.getByLabelText(/Name/)).toHaveValue('Analytics rollout');
    expect(screen.getByLabelText(/Value/)).toHaveValue(48500);
    expect(screen.getByLabelText(/Stage/)).toHaveValue('proposal');
    expect(screen.getByLabelText(/Probability of close/)).toHaveValue(60);
  });

  it('starts a new deal in the stage it was opened from', () => {
    fakeApi({ 'GET /api/organizations': () => organizations, 'GET /api/contacts': () => contacts });
    renderWithApp(<DealForm stage="negotiation" onClose={vi.fn()} />);
    expect(screen.getByLabelText(/Stage/)).toHaveValue('negotiation');
    expect(screen.getByLabelText(/Probability of close/)).toHaveValue(75);
  });
});

const existingDeal = deal({
  id: 50,
  name: 'Analytics rollout',
  organization_id: 1,
  contact_id: 11,
  contact_name: 'Maya Chen',
  stage: 'proposal',
  value: 48500,
  probability: 60,
  close_date: '2027-02-15',
});

function setupEdit(existing: Deal = existingDeal, routes: Routes = {}) {
  const calls = fakeApi({
    'GET /api/organizations': () => organizations,
    'GET /api/contacts': () => contacts,
    [`PUT /api/deals/${existing.id}`]: (body) => ({
      ...existing,
      ...(body as object),
      timeline: [],
    }),
    ...routes,
  });
  const onClose = vi.fn();
  const onSaved = vi.fn();
  renderWithApp(<DealForm deal={existing} onClose={onClose} onSaved={onSaved} />);
  return { calls, onClose, onSaved, user: userEvent.setup() };
}

const savedBody = (calls: { method: string; body: unknown }[]) =>
  calls.find((call) => call.method === 'PUT' || call.method === 'POST')!.body;

describe('DealForm titles and close date', () => {
  afterEach(() => vi.useRealTimers());

  it('is titled New deal or Edit deal', () => {
    fakeApi({ 'GET /api/organizations': () => organizations, 'GET /api/contacts': () => contacts });
    const { unmount } = renderWithApp(<DealForm onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'New deal' })).toBeInTheDocument();
    unmount();
    renderWithApp(<DealForm deal={existingDeal} onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Edit deal' })).toBeInTheDocument();
  });

  it("gives a new deal a close date 30 days from today, and an edit the deal's own", () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T10:30:00') });
    fakeApi({ 'GET /api/organizations': () => organizations, 'GET /api/contacts': () => contacts });
    const { unmount } = renderWithApp(<DealForm onClose={vi.fn()} />);
    expect(screen.getByLabelText(/Close date/)).toHaveValue('2027-01-22');
    unmount();
    renderWithApp(<DealForm deal={existingDeal} onClose={vi.fn()} />);
    expect(screen.getByLabelText(/Close date/)).toHaveValue('2027-02-15');
  });
});

describe('DealForm saving a new deal', () => {
  it('saves from Enter in the name field, says so, hands over the saved deal and closes', async () => {
    const onSaved = vi.fn();
    const onClose = vi.fn();
    const calls = fakeApi({
      'GET /api/organizations': () => organizations,
      'GET /api/contacts': () => contacts,
      'POST /api/deals': (body) => ({ id: 99, ...(body as object), timeline: [] }),
    });
    renderWithApp(<DealForm organizationId={2} onClose={onClose} onSaved={onSaved} />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/Value/), '12000');
    await user.type(screen.getByLabelText(/Name/), 'Pilot{Enter}');

    expect(await screen.findByText('Deal saved')).toBeInTheDocument();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 99, name: 'Pilot' }));
    expect(savedBody(calls)).toMatchObject({
      name: 'Pilot',
      organization_id: 2,
      contact_id: null,
      stage: 'new',
      value: 12000,
    });
  });

  it('trims the name', async () => {
    const { user, calls, onClose } = setup();
    await user.type(screen.getByLabelText(/Name/), '  Rollout  ');
    await user.type(screen.getByLabelText(/Value/), '100');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(savedBody(calls)).toMatchObject({ name: 'Rollout' });
  });

  it('saves the main contact that was chosen, or none', async () => {
    const { user, calls, onClose } = setup();
    await user.type(screen.getByLabelText(/Name/), 'Rollout');
    await user.type(screen.getByLabelText(/Value/), '100');
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent(
        'Northwind Labs',
      ),
    );
    await user.click(screen.getByRole('combobox', { name: 'Main contact' }));
    await user.click(await screen.findByRole('option', { name: 'Dan Whitaker' }));
    expect(screen.getByRole('combobox', { name: 'Main contact' })).toHaveTextContent(
      'Dan Whitaker',
    );

    await user.click(screen.getByRole('combobox', { name: 'Main contact' }));
    await user.click(await screen.findByRole('option', { name: 'No main contact' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(savedBody(calls)).toMatchObject({ contact_id: null });
  });

  it("shows the server's message when the save is refused, and stays open to try again", async () => {
    const { user, onClose } = setup({
      'POST /api/deals': () => failure(422, "That contact doesn't work at this organization."),
    });
    await user.type(screen.getByLabelText(/Name/), 'Rollout');
    await user.type(screen.getByLabelText(/Value/), '100');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "That contact doesn't work at this organization.",
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByText('Deal saved')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('holds the Save button while saving', async () => {
    let answer!: (saved: object) => void;
    const { user, onClose } = setup({
      'POST /api/deals': () => new Promise((resolve) => (answer = resolve)),
    });
    await user.type(screen.getByLabelText(/Name/), 'Rollout');
    await user.type(screen.getByLabelText(/Value/), '100');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();
    answer({ id: 99, timeline: [] });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('closes without saving on Cancel', async () => {
    const { user, calls, onClose } = setup();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
  });

  it('closes without saving on Escape', async () => {
    const { user, calls, onClose } = setup();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
  });
});

describe('DealForm validation', () => {
  it('rejects a negative value and one that is not whole dollars', async () => {
    const { user, calls } = setup();
    const value = screen.getByLabelText(/Value/);
    await user.type(value, '-5');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText("The value can't be negative.")).toBeInTheDocument();

    await user.clear(value);
    await user.type(value, '12.5');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Use whole dollars.')).toBeInTheDocument();
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
  });

  it('rejects a probability over 100, under 0, or not whole', async () => {
    const { user } = setup();
    await user.type(screen.getByLabelText(/Name/), 'Rollout');
    await user.type(screen.getByLabelText(/Value/), '100');
    const probability = screen.getByLabelText(/Probability of close/);
    const save = screen.getByRole('button', { name: 'Save' });

    await user.clear(probability);
    await user.type(probability, '101');
    await user.click(save);
    expect(await screen.findByText('Enter a percentage from 0 to 100.')).toBeInTheDocument();

    await user.clear(probability);
    await user.type(probability, '-1');
    await user.click(save);
    expect(await screen.findByText('Enter a percentage from 0 to 100.')).toBeInTheDocument();

    await user.clear(probability);
    await user.type(probability, '12.5');
    await user.click(save);
    expect(await screen.findByText('Use a whole percentage.')).toBeInTheDocument();
    expect(probability).toHaveAttribute('aria-invalid', 'true');
  });

  it('rejects a name over 120 characters', async () => {
    const { user } = setup();
    await user.click(screen.getByLabelText(/Name/));
    await user.paste('x'.repeat(121));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Keep the name under 120 characters.')).toBeInTheDocument();
  });

  it('rejects a missing close date', async () => {
    const { user } = setup();
    await user.clear(screen.getByLabelText(/Close date/));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter the close date.')).toBeInTheDocument();
  });

  it('asks for an organization', async () => {
    fakeApi({ 'GET /api/organizations': () => organizations, 'GET /api/contacts': () => contacts });
    renderWithApp(<DealForm onClose={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Choose an organization.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });
});

describe('DealForm editing', () => {
  it('saves the edit to the deal, without a probability nobody typed', async () => {
    const { user, calls, onSaved, onClose } = setupEdit();
    const name = screen.getByLabelText(/Name/);
    await user.clear(name);
    await user.type(name, 'Analytics platform');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Deal saved')).toBeInTheDocument();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const put = calls.find((call) => call.method === 'PUT')!;
    expect(put.path).toBe('/api/deals/50');
    expect(put.body).toEqual({
      name: 'Analytics platform',
      organization_id: 1,
      contact_id: 11,
      stage: 'proposal',
      value: 48500,
      close_date: '2027-02-15',
    });
    const saved: DealDetail = onSaved.mock.calls[0][0];
    expect(saved.name).toBe('Analytics platform');
  });

  it("shows the deal's main contact", async () => {
    setupEdit();
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Main contact' })).toHaveTextContent('Maya Chen'),
    );
  });

  it('keeps a probability that was set by hand on an open deal, until the stage changes', async () => {
    const { user, calls, onClose } = setupEdit();
    const probability = screen.getByLabelText(/Probability of close/);
    await user.clear(probability);
    await user.type(probability, '65');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(savedBody(calls)).toMatchObject({ probability: 65, stage: 'proposal' });
  });

  it("does not send a hand-set probability once the stage has changed, so the stage's usual one applies", async () => {
    const { user, calls, onClose } = setupEdit();
    const probability = screen.getByLabelText(/Probability of close/);
    await user.clear(probability);
    await user.type(probability, '65');
    await user.selectOptions(screen.getByLabelText(/Stage/), 'negotiation');
    expect(probability).toHaveValue(75);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(savedBody(calls)).toMatchObject({ stage: 'negotiation' });
    expect(savedBody(calls)).not.toHaveProperty('probability');
  });

  it('locks the probability of a won or lost deal, and says why', async () => {
    const { user, calls, onClose } = setupEdit(
      deal({ ...existingDeal, stage: 'won', probability: 100 }),
    );
    expect(screen.getByLabelText(/Probability of close/)).toBeDisabled();
    expect(screen.getByText('Always 100% for Won.')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Stage/), 'lost');
    expect(screen.getByText('Always 0% for Lost.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(savedBody(calls)).not.toHaveProperty('probability');
  });

  it('unlocks the probability when an open stage is chosen again', async () => {
    const { user } = setupEdit(deal({ ...existingDeal, stage: 'lost', probability: 0 }));
    const probability = screen.getByLabelText(/Probability of close/);
    expect(probability).toBeDisabled();
    await user.selectOptions(screen.getByLabelText(/Stage/), 'qualified');
    expect(probability).toBeEnabled();
    expect(probability).toHaveValue(25);
    expect(screen.queryByText(/^Always/)).not.toBeInTheDocument();
  });

  it('keeps the main contact when the organization chosen is still theirs', async () => {
    const { user } = setupEdit();
    const picker = screen.getByRole('combobox', { name: 'Main contact' });
    await waitFor(() => expect(picker).toHaveTextContent('Maya Chen'));
    await user.click(screen.getByRole('combobox', { name: 'Organization' }));
    await user.click(await screen.findByRole('option', { name: 'Northwind Labs' }));
    expect(picker).toHaveTextContent('Maya Chen');
  });

  it('shows the server message when an edit is refused', async () => {
    const { user, onClose } = setupEdit(existingDeal, {
      'PUT /api/deals/50': () => failure(422, 'That close date is not allowed.'),
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That close date is not allowed.');
    expect(onClose).not.toHaveBeenCalled();
  });
});
