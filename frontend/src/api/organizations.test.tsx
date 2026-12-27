import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  listsRefreshedAfterWrite,
  renderBesideLists,
  renderHookWithClient,
} from '../test/queryHooks';
import { failure, fakeApi } from '../test/render';
import {
  INDUSTRIES,
  useDeleteOrganization,
  useOrganization,
  useOrganizations,
  useSaveOrganization,
  type Organization,
  type OrganizationDetail,
  type OrganizationIn,
} from './organizations';

// An organization's name shows on contacts, deals, the board and the dashboard.
const SHOWN_WITH_ORGANIZATIONS = ['contacts', 'dashboard', 'deals', 'organizations', 'pipeline'];

const northwind: Organization = {
  id: 1,
  name: 'Northwind Labs',
  website: 'https://northwind.example',
  industry: 'Software',
  notes: null,
  contact_count: 2,
  open_deal_count: 1,
  open_value: 12000,
  added_by: null,
  changed_by: null,
  created_at: '2026-12-01T09:00:00',
  updated_at: '2026-12-01T09:00:00',
};

const northwindDetail: OrganizationDetail = {
  id: 1,
  name: 'Northwind Labs',
  website: 'https://northwind.example',
  industry: 'Software',
  notes: null,
  contacts: [],
  deals: [],
  added_by: null,
  changed_by: null,
  created_at: '2026-12-01T09:00:00',
  updated_at: '2026-12-01T09:00:00',
};

const formData: OrganizationIn = { name: 'Northwind Labs', industry: 'Software' };

describe('INDUSTRIES', () => {
  it('lists the ten industries of the spec, once each', () => {
    expect(INDUSTRIES).toEqual([
      'Software',
      'Financial services',
      'Healthcare',
      'Retail',
      'Manufacturing',
      'Logistics',
      'Education',
      'Media',
      'Professional services',
      'Other',
    ]);
  });
});

describe('useOrganizations', () => {
  it('loads every organization', async () => {
    const calls = fakeApi({ 'GET /api/organizations': () => [northwind] });
    const { result } = renderHookWithClient(useOrganizations);

    await waitFor(() => expect(result.current.data).toEqual([northwind]));

    expect(calls).toEqual([{ method: 'GET', path: '/api/organizations', body: undefined }]);
  });

  it("reports the server's message when loading fails", async () => {
    fakeApi({ 'GET /api/organizations': () => failure(500, 'The server had a problem.') });
    const { result } = renderHookWithClient(useOrganizations);

    await waitFor(() => expect(result.current.error?.message).toBe('The server had a problem.'));
  });
});

describe('useOrganization', () => {
  it("loads that organization's page", async () => {
    const calls = fakeApi({ 'GET /api/organizations/1': () => northwindDetail });
    const { result } = renderHookWithClient(() => useOrganization(1));

    await waitFor(() => expect(result.current.data).toEqual(northwindDetail));

    expect(calls).toEqual([{ method: 'GET', path: '/api/organizations/1', body: undefined }]);
  });

  it("reports the server's message when the organization is gone", async () => {
    fakeApi({ 'GET /api/organizations/1': () => failure(404, "That organization doesn't exist.") });
    const { result } = renderHookWithClient(() => useOrganization(1));

    await waitFor(() =>
      expect(result.current.error?.message).toBe("That organization doesn't exist."),
    );
  });
});

describe('useSaveOrganization', () => {
  it('posts a new organization, then refreshes everything that shows organizations', async () => {
    const { result, calls } = await renderBesideLists(useSaveOrganization, {
      'POST /api/organizations': () => northwindDetail,
    });

    await expect(act(() => result.current.mutateAsync({ data: formData }))).resolves.toEqual(
      northwindDetail,
    );

    expect(calls).toContainEqual({ method: 'POST', path: '/api/organizations', body: formData });
    expect(listsRefreshedAfterWrite(calls)).toEqual(SHOWN_WITH_ORGANIZATIONS);
  });

  it('puts changes to an existing organization, then refreshes everything that shows organizations', async () => {
    const { result, calls } = await renderBesideLists(useSaveOrganization, {
      'PUT /api/organizations/1': () => northwindDetail,
    });

    await act(() => result.current.mutateAsync({ id: 1, data: formData }));

    expect(calls).toContainEqual({ method: 'PUT', path: '/api/organizations/1', body: formData });
    expect(listsRefreshedAfterWrite(calls)).toEqual(SHOWN_WITH_ORGANIZATIONS);
  });

  it("fails with the server's message and refreshes nothing", async () => {
    const { result, calls } = await renderBesideLists(useSaveOrganization, {
      'POST /api/organizations': () =>
        failure(409, 'An organization with that name already exists.'),
    });

    await expect(act(() => result.current.mutateAsync({ data: formData }))).rejects.toThrow(
      'An organization with that name already exists.',
    );

    expect(listsRefreshedAfterWrite(calls)).toEqual([]);
  });
});

describe('useDeleteOrganization', () => {
  it('deletes that organization, then refreshes everything that shows organizations', async () => {
    const { result, calls } = await renderBesideLists(useDeleteOrganization, {
      'DELETE /api/organizations/1': () => undefined,
    });

    await act(() => result.current.mutateAsync(1));

    expect(calls).toContainEqual({
      method: 'DELETE',
      path: '/api/organizations/1',
      body: undefined,
    });
    expect(listsRefreshedAfterWrite(calls)).toEqual(SHOWN_WITH_ORGANIZATIONS);
  });

  it("doesn't fetch the deleted organization's page again", async () => {
    const { result, calls } = await renderBesideLists(
      () => ({ remove: useDeleteOrganization(), page: useOrganization(1) }),
      {
        'GET /api/organizations/1': () => northwindDetail,
        'DELETE /api/organizations/1': () => undefined,
      },
    );
    await waitFor(() => expect(result.current.page.data).toEqual(northwindDetail));

    await act(() => result.current.remove.mutateAsync(1));

    expect(
      calls.filter((call) => call.path === '/api/organizations/1' && call.method === 'GET'),
    ).toHaveLength(1);
  });

  it("fails with the server's message and refreshes nothing", async () => {
    const { result, calls } = await renderBesideLists(useDeleteOrganization, {
      'DELETE /api/organizations/1': () => failure(404, "That organization doesn't exist."),
    });

    await expect(act(() => result.current.mutateAsync(1))).rejects.toThrow(
      "That organization doesn't exist.",
    );

    expect(listsRefreshedAfterWrite(calls)).toEqual([]);
  });
});
