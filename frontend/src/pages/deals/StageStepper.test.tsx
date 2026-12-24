import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { DealDetail } from '../../api/deals';
import { deal } from '../../test/fixtures';
import { failure, fakeApi, renderWithApp, type Routes } from '../../test/render';
import { StageStepper } from './StageStepper';

const STAGE_NAMES = ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'];

function detail(fields: Partial<DealDetail> = {}): DealDetail {
  return { ...deal({ id: 7, name: 'Analytics rollout', contact_id: 3, ...fields }), timeline: [] };
}

function setup(current: DealDetail, routes: Routes = {}) {
  const calls = fakeApi({
    'PUT /api/deals/7': (body) => ({ ...current, ...(body as object) }),
    ...routes,
  });
  renderWithApp(<StageStepper deal={current} />);
  return { calls, user: userEvent.setup() };
}

const stageButton = (name: string) => screen.getByRole('button', { name });
// A stage the deal has been through shows a tick in its dot.
const hasTick = (name: string) => stageButton(name).querySelector('svg') !== null;

describe('StageStepper', () => {
  it('shows the six stages in pipeline order', () => {
    setup(detail());
    const buttons = screen.getAllByRole('button').map((button) => button.textContent);
    expect(buttons).toEqual(STAGE_NAMES);
  });

  it('marks the current stage, and ticks the stages the deal has been through', () => {
    setup(detail({ stage: 'proposal' }));
    expect(stageButton('Proposal')).toHaveAttribute('aria-current', 'step');
    expect(screen.getAllByRole('button', { current: 'step' })).toHaveLength(1);
    expect(['New', 'Qualified'].map(hasTick)).toEqual([true, true]);
    expect(['Proposal', 'Negotiation', 'Won', 'Lost'].map(hasTick)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });

  it('ticks nothing for a new deal', () => {
    setup(detail({ stage: 'new' }));
    expect(STAGE_NAMES.some(hasTick)).toBe(false);
  });

  it('ticks every open stage for a won deal, but not Lost', () => {
    setup(detail({ stage: 'won' }));
    expect(stageButton('Won')).toHaveAttribute('aria-current', 'step');
    expect(['New', 'Qualified', 'Proposal', 'Negotiation'].every(hasTick)).toBe(true);
    expect(hasTick('Lost')).toBe(false);
  });

  it('ticks nothing for a lost deal, which never got to Won', () => {
    setup(detail({ stage: 'lost' }));
    expect(stageButton('Lost')).toHaveAttribute('aria-current', 'step');
    expect(STAGE_NAMES.some(hasTick)).toBe(false);
  });

  it("clicking a stage saves the deal in it and says so, leaving the stage's rules to the server", async () => {
    const current = detail({ stage: 'new', value: 48500, close_date: '2027-02-15' });
    const { calls, user } = setup(current);

    await user.click(stageButton('Negotiation'));

    expect(await screen.findByText('Moved to Negotiation')).toBeInTheDocument();
    const [put] = calls.filter((call) => call.method === 'PUT');
    expect(put.path).toBe('/api/deals/7');
    // No probability and no new close date: the server applies the stage's rules.
    expect(put.body).toEqual({
      name: 'Analytics rollout',
      organization_id: 1,
      contact_id: 3,
      stage: 'negotiation',
      value: 48500,
      close_date: '2027-02-15',
    });
  });

  it('moves a deal to Won or Lost the same way', async () => {
    const { calls, user } = setup(detail({ stage: 'negotiation' }));
    await user.click(stageButton('Won'));
    expect(await screen.findByText('Moved to Won')).toBeInTheDocument();
    await user.click(stageButton('Lost'));
    expect(await screen.findByText('Moved to Lost')).toBeInTheDocument();
    const stages = calls
      .filter((call) => call.method === 'PUT')
      .map((call) => (call.body as { stage: string }).stage);
    expect(stages).toEqual(['won', 'lost']);
  });

  it('does nothing when the current stage is clicked', async () => {
    const { calls, user } = setup(detail({ stage: 'proposal' }));
    await user.click(stageButton('Proposal'));
    expect(calls).toEqual([]);
    expect(screen.queryByText(/Moved to/)).not.toBeInTheDocument();
  });

  it("shows the server's message when the move is refused", async () => {
    const { user } = setup(detail(), {
      'PUT /api/deals/7': () => failure(422, "That contact doesn't work at this organization."),
    });
    await user.click(stageButton('Qualified'));
    expect(
      await screen.findByText("That contact doesn't work at this organization."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Moved to/)).not.toBeInTheDocument();
  });

  it('holds the buttons while the move is saving', async () => {
    let answer!: (saved: object) => void;
    const current = detail();
    const { user } = setup(current, {
      'PUT /api/deals/7': () => new Promise((resolve) => (answer = resolve)),
    });

    await user.click(stageButton('Proposal'));
    await waitFor(() => expect(stageButton('Won')).toBeDisabled());
    expect(STAGE_NAMES.every((name) => stageButton(name).hasAttribute('disabled'))).toBe(true);

    answer({ ...current, stage: 'proposal' });
    await waitFor(() => expect(stageButton('Won')).toBeEnabled());
  });
});
