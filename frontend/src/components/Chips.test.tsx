import { render, screen } from '@testing-library/react';
import type { Status } from '../api/contacts';
import type { Stage } from '../api/deals';
import { LateTag, StageChip, StatusChip } from './Chips';

describe('StageChip', () => {
  it.each<[Stage, string]>([
    ['new', 'New'],
    ['qualified', 'Qualified'],
    ['proposal', 'Proposal'],
    ['negotiation', 'Negotiation'],
    ['won', 'Won'],
    ['lost', 'Lost'],
  ])('says %s as "%s", in words as well as colour', (stage, label) => {
    render(<StageChip stage={stage} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

describe('StatusChip', () => {
  it.each<[Status, string]>([
    ['lead', 'Lead'],
    ['qualified', 'Qualified'],
    ['customer', 'Customer'],
  ])('says %s as "%s"', (status, label) => {
    render(<StatusChip status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

describe('LateTag', () => {
  it('says Late, so colour is not the only signal', () => {
    render(<LateTag />);
    expect(screen.getByText('Late')).toBeInTheDocument();
  });
});
