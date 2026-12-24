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
  useDeal,
  useDeals,
  useDeleteDeal,
  useSaveDeal,
  type DealDetail,
  type DealIn,
} from './deals';

// A deal's stage, value and names show nearly everywhere.
const SHOWN_WITH_DEALS = ['contacts', 'dashboard', 'deals', 'organizations', 'pipeline'];

const renewal = deal({ id: 21, name: 'Annual renewal' });
const renewalDetail: DealDetail = { ...renewal, timeline: [activity({ deal_id: 21 })] };

const formData: DealIn = {
  name: 'Annual renewal',
  organization_id: 1,
  stage: 'new',
  value: 10000,
  close_date: '2027-01-31',
};

describe('useDeals', () => {
  it('loads every deal, whatever its stage', async () => {
    const calls = fakeApi({ 'GET /api/deals?filter=all': () => [renewal] });
    const { result } = renderHookWithClient(useDeals);

    await waitFor(() => expect(result.current.data).toEqual([renewal]));

    expect(calls).toEqual([{ method: 'GET', path: '/api/deals?filter=all', body: undefined }]);
  });

  it("reports the server's message when loading fails", async () => {
    fakeApi({ 'GET /api/deals?filter=all': () => failure(500, 'The server had a problem.') });
    const { result } = renderHookWithClient(useDeals);

    await waitFor(() => expect(result.current.error?.message).toBe('The server had a problem.'));
  });
});

describe('useDeal', () => {
  it("loads that deal's page", async () => {
    const calls = fakeApi({ 'GET /api/deals/21': () => renewalDetail });
    const { result } = renderHookWithClient(() => useDeal(21));

    await waitFor(() => expect(result.current.data).toEqual(renewalDetail));

    expect(calls).toEqual([{ method: 'GET', path: '/api/deals/21', body: undefined }]);
  });

  it("reports the server's message when the deal is gone", async () => {
    fakeApi({ 'GET /api/deals/21': () => failure(404, "That deal doesn't exist.") });
    const { result } = renderHookWithClient(() => useDeal(21));

    await waitFor(() => expect(result.current.error?.message).toBe("That deal doesn't exist."));
  });
});

describe('useSaveDeal', () => {
  it('posts a new deal, then refreshes everything that shows deals', async () => {
    const { result, calls } = await renderBesideLists(useSaveDeal, {
      'POST /api/deals': () => renewalDetail,
    });

    await expect(act(() => result.current.mutateAsync({ data: formData }))).resolves.toEqual(
      renewalDetail,
    );

    expect(calls).toContainEqual({ method: 'POST', path: '/api/deals', body: formData });
    expect(listsRefreshedAfterWrite(calls)).toEqual(SHOWN_WITH_DEALS);
  });

  it('puts changes to an existing deal, then refreshes everything that shows deals', async () => {
    const { result, calls } = await renderBesideLists(useSaveDeal, {
      'PUT /api/deals/21': () => renewalDetail,
    });

    await act(() => result.current.mutateAsync({ id: 21, data: formData }));

    expect(calls).toContainEqual({ method: 'PUT', path: '/api/deals/21', body: formData });
    expect(listsRefreshedAfterWrite(calls)).toEqual(SHOWN_WITH_DEALS);
  });

  it("fails with the server's message and refreshes nothing", async () => {
    const { result, calls } = await renderBesideLists(useSaveDeal, {
      'POST /api/deals': () => failure(422, 'That organization no longer exists.'),
    });

    await expect(act(() => result.current.mutateAsync({ data: formData }))).rejects.toThrow(
      'That organization no longer exists.',
    );

    expect(listsRefreshedAfterWrite(calls)).toEqual([]);
  });
});

describe('useDeleteDeal', () => {
  it('deletes that deal, then refreshes everything that shows deals', async () => {
    const { result, calls } = await renderBesideLists(useDeleteDeal, {
      'DELETE /api/deals/21': () => undefined,
    });

    await act(() => result.current.mutateAsync(21));

    expect(calls).toContainEqual({ method: 'DELETE', path: '/api/deals/21', body: undefined });
    expect(listsRefreshedAfterWrite(calls)).toEqual(SHOWN_WITH_DEALS);
  });

  it("doesn't fetch the deleted deal's page again", async () => {
    const { result, calls } = await renderBesideLists(
      () => ({ remove: useDeleteDeal(), page: useDeal(21) }),
      { 'GET /api/deals/21': () => renewalDetail, 'DELETE /api/deals/21': () => undefined },
    );
    await waitFor(() => expect(result.current.page.data).toEqual(renewalDetail));

    await act(() => result.current.remove.mutateAsync(21));

    expect(
      calls.filter((call) => call.path === '/api/deals/21' && call.method === 'GET'),
    ).toHaveLength(1);
  });

  it("fails with the server's message and refreshes nothing", async () => {
    const { result, calls } = await renderBesideLists(useDeleteDeal, {
      'DELETE /api/deals/21': () => failure(404, "That deal doesn't exist."),
    });

    await expect(act(() => result.current.mutateAsync(21))).rejects.toThrow(
      "That deal doesn't exist.",
    );

    expect(listsRefreshedAfterWrite(calls)).toEqual([]);
  });
});
