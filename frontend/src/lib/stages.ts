// Stages, statuses and activity types: their labels and colours.
// Keyed by the API's generated types, so a stage added or renamed on the server
// is a compile error here until it's handled.
import type { ActivityType } from '../api/activities';
import type { Status } from '../api/contacts';
import type { Stage } from '../api/deals';

export interface Look {
  label: string;
  fill: string; // the brand colour, for bars and dots
  tint: string; // for chips and icon circles, with ink text
  text: string; // the text shade, for text and lines on a panel
}

// Each colour's look is made of tokens from styles/tokens.css, so it follows the mode.
type Colour = Omit<Look, 'label'>;
const CERULEAN: Colour = {
  fill: 'var(--cerulean)',
  tint: 'var(--cerulean-tint)',
  text: 'var(--cerulean-text)',
};
const MARIGOLD: Colour = {
  fill: 'var(--marigold)',
  tint: 'var(--marigold-tint)',
  text: 'var(--marigold-text)',
};
const CORAL: Colour = {
  fill: 'var(--coral)',
  tint: 'var(--coral-tint)',
  text: 'var(--coral-text)',
};
const SEA_GREEN: Colour = {
  fill: 'var(--sea-green)',
  tint: 'var(--sea-green-tint)',
  text: 'var(--sea-green-text)',
};
const MIDNIGHT: Colour = {
  fill: 'var(--midnight-fill)',
  tint: 'var(--midnight-tint)',
  text: 'var(--ink)',
};
const GREY: Colour = { fill: 'var(--grey)', tint: 'var(--grey-tint)', text: 'var(--muted)' };

export const STAGE_ORDER: Stage[] = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];
export const OPEN_STAGES: Stage[] = ['new', 'qualified', 'proposal', 'negotiation'];

export const STAGES: Record<Stage, Look> = {
  new: { label: 'New', ...CERULEAN },
  qualified: { label: 'Qualified', ...MARIGOLD },
  proposal: { label: 'Proposal', ...CORAL },
  negotiation: { label: 'Negotiation', ...MIDNIGHT },
  won: { label: 'Won', ...SEA_GREEN },
  lost: { label: 'Lost', ...GREY },
};

/** Also in backend/app/stages.py; both are pinned to the intent's numbers by a test. */
export const USUAL_PROBABILITY: Record<Stage, number> = {
  new: 10,
  qualified: 25,
  proposal: 50,
  negotiation: 75,
  won: 100,
  lost: 0,
};

export const STATUS_ORDER: Status[] = ['lead', 'qualified', 'customer'];

export const STATUSES: Record<Status, Look> = {
  lead: { label: 'Lead', ...CERULEAN },
  qualified: { label: 'Qualified', ...MARIGOLD },
  customer: { label: 'Customer', ...SEA_GREEN },
};

export const ACTIVITY_TYPES: Record<ActivityType, Look> = {
  note: { label: 'Note', ...MARIGOLD },
  call: { label: 'Call', ...SEA_GREEN },
  email: { label: 'Email', ...CERULEAN },
  stage_change: { label: 'Stage change', ...MIDNIGHT },
};

export function isOpen(stage: Stage): boolean {
  return OPEN_STAGES.includes(stage);
}

/** Open, with a close date ("2026-12-01") before today. */
export function isLate(stage: Stage, closeDate: string, today: string): boolean {
  return isOpen(stage) && closeDate < today;
}

/** Won and Lost have a fixed probability. */
export function probabilityIsLocked(stage: Stage): boolean {
  return stage === 'won' || stage === 'lost';
}
