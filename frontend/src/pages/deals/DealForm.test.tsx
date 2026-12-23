import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { deal } from '../../test/fixtures';
import { fakeApi, renderWithApp } from '../../test/render';
import { DealForm } from './DealForm';

const organizations = [
  { id: 1, name: 'Northwind Labs', website: null, industry: null, notes: null, contact_count: 2, open_deal_count: 0, open_value: 0, created_at: '', updated_at: '' },
  { id: 2, name: 'Atlas Financial', website: null, industry: null, notes: null, contact_count: 1, open_deal_count: 0, open_value: 0, created_at: '', updated_at: '' },
];
const contact = (id: number, name: string, organization_id: number) => ({
  id, name, organization_id, organization_name: '', email: null, phone: null, job_title: null, status: 'lead', created_at: '', updated_at: '',
});
const contacts = [contact(11, 'Maya Chen', 1), contact(12, 'Dan Whitaker', 1), contact(21, 'Hannah Becker', 2)];

function setup() {
  const calls = fakeApi({
    'GET /api/organizations': () => organizations,
    'GET /api/contacts': () => contacts,
    'POST /api/deals': (body) => ({ id: 99, ...(body as object), timeline: [] }),
  });
  const onClose = vi.fn();
  renderWithApp(<DealForm organizationId={1} onClose={onClose} />);
  return { calls, onClose, user: userEvent.setup() };
}

describe('DealForm', () => {
  it("keeps a main contact who has since moved to another organization", async () => {
    // Hannah now works at Atlas, but this Northwind deal keeps her (concern 8).
    const existing = deal({ id: 50, organization_id: 1, contact_id: 21, contact_name: 'Hannah Becker' });
    const bluestem = { ...organizations[0], id: 3, name: 'Bluestem Bank' };
    fakeApi({ 'GET /api/organizations': () => [...organizations, bluestem], 'GET /api/contacts': () => contacts });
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
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent('Northwind Labs'));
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
});
