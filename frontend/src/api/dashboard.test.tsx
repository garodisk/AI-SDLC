import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { quietDashboard } from '../test/appData';
import { renderHookWithClient } from '../test/queryHooks';
import { failure, fakeApi } from '../test/render';
import { useDashboard } from './dashboard';

describe('useDashboard', () => {
  it("loads the dashboard's figures in one request", async () => {
    const calls = fakeApi({ 'GET /api/dashboard': () => quietDashboard });
    const { result } = renderHookWithClient(useDashboard);

    await waitFor(() => expect(result.current.data).toEqual(quietDashboard));

    expect(calls).toEqual([{ method: 'GET', path: '/api/dashboard', body: undefined }]);
  });

  it("reports the server's message when loading fails", async () => {
    fakeApi({ 'GET /api/dashboard': () => failure(500, 'The server had a problem.') });
    const { result } = renderHookWithClient(useDashboard);

    await waitFor(() => expect(result.current.error?.message).toBe('The server had a problem.'));
  });
});
