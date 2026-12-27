import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderHookWithClient } from '../test/queryHooks';
import { failure, fakeApi } from '../test/render';
import { useMe } from './auth';

describe('useMe', () => {
  it("loads the signed-in person's name, initials and email", async () => {
    const me = { id: 'abc', email: 'maya.chen@acme.com', name: 'Maya Chen', initials: 'MC' };
    const calls = fakeApi({ 'GET /api/me': () => me });
    const { result } = renderHookWithClient(useMe);

    await waitFor(() => expect(result.current.data).toEqual(me));

    expect(calls).toEqual([{ method: 'GET', path: '/api/me', body: undefined }]);
  });

  it("reports the server's message when loading fails", async () => {
    fakeApi({ 'GET /api/me': () => failure(500, 'The server had a problem.') });
    const { result } = renderHookWithClient(useMe);

    await waitFor(() => expect(result.current.error?.message).toBe('The server had a problem.'));
  });
});
