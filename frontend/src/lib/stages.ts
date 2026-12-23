// Stages, statuses and activity types: their labels and colours.
// Keyed by the API's generated types, so a stage added or renamed on the server
// is a compile error here until it's handled.
import type { ActivityType } from '../api/activities';
import type { Status } from '../api/contacts';
import type { Stage } from '../api/deals';

export interface Look {
  label: string;
  fill: string; // the brand colour, for bars and dots
  tint: string; // for chips and icon circles, with Midnight text
  text: string; // the text shade, for text and lines on white
}

export const STAGE_ORDER: Stage[] = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];
export const OPEN_STAGES: Stage[] = ['new', 'qualified', 'proposal', 'negotiation'];

export const STAGES: Record<Stage, Look> = {
  new: { label: 'New', fill: '#118AB2', tint: '#D4EAF1', text: '#0E7699' },
  qualified: { label: 'Qualified', fill: '#FFC145', tint: '#FFF4DE', text: '#896825' },
  proposal: { label: 'Proposal', fill: '#F78C6B', tint: '#FEEAE4', text: '#A05A45' },
  negotiation: { label: 'Negotiation', fill: '#073B4C', tint: '#D2DCDF', text: '#073B4C' },
  won: { label: 'Won', fill: '#06D6A0', tint: '#D2F8EE', text: '#037C5C' },
  lost: { label: 'Lost', fill: '#B7C5CA', tint: '#EEF2F3', text: '#4E6A74' },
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
  lead: { label: 'Lead', fill: '#118AB2', tint: '#D4EAF1', text: '#0E7699' },
  qualified: { label: 'Qualified', fill: '#FFC145', tint: '#FFF4DE', text: '#896825' },
  customer: { label: 'Customer', fill: '#06D6A0', tint: '#D2F8EE', text: '#037C5C' },
};

export const ACTIVITY_TYPES: Record<ActivityType, Look> = {
  note: { label: 'Note', fill: '#FFC145', tint: '#FFF4DE', text: '#896825' },
  call: { label: 'Call', fill: '#06D6A0', tint: '#D2F8EE', text: '#037C5C' },
  email: { label: 'Email', fill: '#118AB2', tint: '#D4EAF1', text: '#0E7699' },
  stage_change: { label: 'Stage change', fill: '#073B4C', tint: '#D2DCDF', text: '#073B4C' },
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
