import { isLate, isOpen, probabilityIsLocked, STAGE_ORDER, USUAL_PROBABILITY } from './stages';

describe('stages', () => {
  it('has the usual probabilities from the intent', () => {
    expect(USUAL_PROBABILITY).toEqual({
      new: 10,
      qualified: 25,
      proposal: 50,
      negotiation: 75,
      won: 100,
      lost: 0,
    });
  });

  it('lists the six stages in order, with four open', () => {
    expect(STAGE_ORDER).toEqual(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']);
    expect(STAGE_ORDER.filter(isOpen)).toEqual(['new', 'qualified', 'proposal', 'negotiation']);
  });

  it('locks the probability for Won and Lost only', () => {
    expect(STAGE_ORDER.filter(probabilityIsLocked)).toEqual(['won', 'lost']);
  });

  it('marks open deals with a past close date as late, at the edges', () => {
    const today = '2026-12-23';
    expect(isLate('proposal', '2026-12-22', today)).toBe(true);
    expect(isLate('proposal', '2026-12-23', today)).toBe(false);
    expect(isLate('proposal', '2026-12-24', today)).toBe(false);
    expect(isLate('won', '2026-01-01', today)).toBe(false);
    expect(isLate('lost', '2026-01-01', today)).toBe(false);
  });
});
