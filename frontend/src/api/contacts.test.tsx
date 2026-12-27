import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { activity, deal } from '../test/fixtures';
import {
  listsRefreshedAfterWrite,
  renderBesideLists,
  renderHookWithClient,
} from '../test/queryHooks';
import { failure, fakeApi } from '../test/render';
import {
  useContact,
  useContacts,
  useDeleteContact,
  useSaveContact,
  type Contact,
  type ContactDetail,
  type ContactIn,
} from './contacts';

// A contact's name and status show on deals, organizations, the board and the dashboard.
const SHOWN_WITH_CONTACTS = ['contacts', 'dashboard', 'deals', 'organizations', 'pipeline'];

const maya: Contact = {
  id: 4,
  name: 'Maya Chen',
  email: 'maya@northwind.example',
  phone: null,
  job_title: 'Head of Sales',
  status: 'qualified',
  organization_id: 1,
  organization_name: 'Northwind Labs',
  added_by: null,
  changed_by: null,
  created_at: '2026-12-01T09:00:00',
  updated_at: '2026-12-01T09:00:00',
};

const mayaDetail: ContactDetail = {
  ...maya,
  deals: [deal({ contact_id: 4, contact_name: 'Maya Chen' })],
  timeline: [activity({ contact_id: 4 })],
};

const formData: ContactIn = { name: 'Maya Chen', status: 'qualified', organization_id: 1 };

describe('useContacts', () => {
  it('loads every contact', async () => {
    const calls = fakeApi({ 'GET /api/contacts': () => [maya] });
    const { result } = renderHookWithClient(useContacts);

    await waitFor(() => expect(result.current.data).toEqual([maya]));

    expect(calls).toEqual([{ method: 'GET', path: '/api/contacts', body: undefined }]);
  });

  it("reports the server's message when loading fails", async () => {
    fakeApi({ 'GET /api/contacts': () => failure(500, 'The server had a problem.') });
    const { result } = renderHookWithClient(useContacts);

    await waitFor(() => expect(result.current.error?.message).toBe('The server had a problem.'));
  });
});

describe('useContact', () => {
  it("loads that contact's page", async () => {
    const calls = fakeApi({ 'GET /api/contacts/4': () => mayaDetail });
    const { result } = renderHookWithClient(() => useContact(4));

    await waitFor(() => expect(result.current.data).toEqual(mayaDetail));

    expect(calls).toEqual([{ method: 'GET', path: '/api/contacts/4', body: undefined }]);
  });

  it("reports the server's message when the contact is gone", async () => {
    fakeApi({ 'GET /api/contacts/4': () => failure(404, "That contact doesn't exist.") });
    const { result } = renderHookWithClient(() => useContact(4));

    await waitFor(() => expect(result.current.error?.message).toBe("That contact doesn't exist."));
  });
});

describe('useSaveContact', () => {
  it('posts a new contact, then refreshes everything that shows contacts', async () => {
    const { result, calls } = await renderBesideLists(useSaveContact, {
      'POST /api/contacts': () => mayaDetail,
    });

    await expect(act(() => result.current.mutateAsync({ data: formData }))).resolves.toEqual(
      mayaDetail,
    );

    expect(calls).toContainEqual({ method: 'POST', path: '/api/contacts', body: formData });
    expect(listsRefreshedAfterWrite(calls)).toEqual(SHOWN_WITH_CONTACTS);
  });

  it('puts changes to an existing contact, then refreshes everything that shows contacts', async () => {
    const { result, calls } = await renderBesideLists(useSaveContact, {
      'PUT /api/contacts/4': () => mayaDetail,
    });

    await act(() => result.current.mutateAsync({ id: 4, data: formData }));

    expect(calls).toContainEqual({ method: 'PUT', path: '/api/contacts/4', body: formData });
    expect(listsRefreshedAfterWrite(calls)).toEqual(SHOWN_WITH_CONTACTS);
  });

  it("fails with the server's message and refreshes nothing", async () => {
    const { result, calls } = await renderBesideLists(useSaveContact, {
      'POST /api/contacts': () => failure(422, 'Enter a valid email address.'),
    });

    await expect(act(() => result.current.mutateAsync({ data: formData }))).rejects.toThrow(
      'Enter a valid email address.',
    );

    expect(listsRefreshedAfterWrite(calls)).toEqual([]);
  });
});

describe('useDeleteContact', () => {
  it('deletes that contact, then refreshes everything that shows contacts', async () => {
    const { result, calls } = await renderBesideLists(useDeleteContact, {
      'DELETE /api/contacts/4': () => undefined,
    });

    await act(() => result.current.mutateAsync(4));

    expect(calls).toContainEqual({ method: 'DELETE', path: '/api/contacts/4', body: undefined });
    expect(listsRefreshedAfterWrite(calls)).toEqual(SHOWN_WITH_CONTACTS);
  });

  it("doesn't fetch the deleted contact's page again", async () => {
    const { result, calls } = await renderBesideLists(
      () => ({ remove: useDeleteContact(), page: useContact(4) }),
      { 'GET /api/contacts/4': () => mayaDetail, 'DELETE /api/contacts/4': () => undefined },
    );
    await waitFor(() => expect(result.current.page.data).toEqual(mayaDetail));

    await act(() => result.current.remove.mutateAsync(4));

    expect(
      calls.filter((call) => call.path === '/api/contacts/4' && call.method === 'GET'),
    ).toHaveLength(1);
  });

  it("fails with the server's message and refreshes nothing", async () => {
    const { result, calls } = await renderBesideLists(useDeleteContact, {
      'DELETE /api/contacts/4': () => failure(404, "That contact doesn't exist."),
    });

    await expect(act(() => result.current.mutateAsync(4))).rejects.toThrow(
      "That contact doesn't exist.",
    );

    expect(listsRefreshedAfterWrite(calls)).toEqual([]);
  });
});
