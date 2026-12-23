import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import { fakeApi, renderWithApp } from '../test/render';
import { ConfirmDeleteDialog, deleteMessage } from './ConfirmDeleteDialog';

describe('deleteMessage', () => {
  it('describes an organization', () => {
    expect(deleteMessage('organization', 'Northwind Labs', { contacts: 4, deals: 3, activities: 14 })).toBe(
      'Delete Northwind Labs? Its 3 deals and their 14 activities will also be deleted. Its 4 contacts will be kept, with no organization.',
    );
    expect(deleteMessage('organization', 'A', { contacts: 1, deals: 1, activities: 1 })).toBe(
      'Delete A? Its 1 deal and its 1 activity will also be deleted. Its 1 contact will be kept, with no organization.',
    );
    expect(deleteMessage('organization', 'A', { contacts: 0, deals: 2, activities: 0 })).toBe('Delete A? Its 2 deals will also be deleted.');
  });

  it('describes a contact, saying "their"', () => {
    expect(deleteMessage('contact', 'Maya Chen', { contacts: 0, deals: 2, activities: 6 })).toBe(
      'Delete Maya Chen? Their 6 activities will also be deleted. 2 deals will be kept, with no main contact.',
    );
    expect(deleteMessage('contact', 'Maya Chen', { contacts: 0, deals: 1, activities: 1 })).toBe(
      'Delete Maya Chen? Their 1 activity will also be deleted. 1 deal will be kept, with no main contact.',
    );
  });

  it('describes a deal', () => {
    expect(deleteMessage('deal', 'Analytics platform rollout', { contacts: 0, deals: 0, activities: 9 })).toBe(
      'Delete Analytics platform rollout? Its 9 activities will also be deleted.',
    );
  });

  it('says only that it cannot be undone when nothing is linked', () => {
    expect(deleteMessage('contact', 'Maya Chen', { contacts: 0, deals: 0, activities: 0 })).toBe("Delete Maya Chen? This can't be undone.");
  });
});

describe('ConfirmDeleteDialog', () => {
  it('loads the counts, and starts with focus on Cancel', async () => {
    fakeApi({ 'GET /api/deals/7/delete-impact': () => ({ contacts: 0, deals: 0, activities: 2 }) });
    renderWithApp(<ConfirmDeleteDialog open onOpenChange={() => {}} kind="deal" id={7} name="Rollout" onConfirm={vi.fn()} />);
    expect(await screen.findByText('Delete Rollout? Its 2 activities will also be deleted.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
  });
});
