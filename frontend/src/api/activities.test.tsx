import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { activity } from '../test/fixtures';
import { listsRefreshedAfterWrite, renderBesideLists } from '../test/queryHooks';
import { failure } from '../test/render';
import {
  useDeleteActivity,
  useEditActivity,
  useLogActivity,
  useSetDone,
  type ActivityIn,
  type ActivityUpdate,
} from './activities';

// Activities show on contact and deal pages and on the dashboard, and nowhere else.
const SHOWN_WITH_ACTIVITIES = ['contacts', 'dashboard', 'deals'];

describe('useLogActivity', () => {
  it('posts the activity, then refreshes where activities show', async () => {
    const logged: ActivityIn = {
      type: 'call',
      contact_id: 4,
      description: 'Called about the budget',
      follow_up_date: '2026-12-30',
    };
    const saved = activity({
      id: 9,
      type: 'call',
      contact_id: 4,
      description: 'Called about the budget',
      follow_up_date: '2026-12-30',
    });
    const { result, calls } = await renderBesideLists(useLogActivity, {
      'POST /api/activities': () => saved,
    });

    await expect(act(() => result.current.mutateAsync(logged))).resolves.toEqual(saved);

    expect(calls).toContainEqual({ method: 'POST', path: '/api/activities', body: logged });
    expect(listsRefreshedAfterWrite(calls)).toEqual(SHOWN_WITH_ACTIVITIES);
  });

  it("fails with the server's message and refreshes nothing", async () => {
    const { result, calls } = await renderBesideLists(useLogActivity, {
      'POST /api/activities': () => failure(422, 'Add a description.'),
    });

    await expect(
      act(() => result.current.mutateAsync({ type: 'note', description: '' })),
    ).rejects.toThrow('Add a description.');

    expect(listsRefreshedAfterWrite(calls)).toEqual([]);
  });
});

describe('useEditActivity', () => {
  it('puts the changes to that activity, then refreshes where activities show', async () => {
    const changes: ActivityUpdate = {
      type: 'email',
      description: 'Sent the proposal',
      occurred_at: '2026-12-21T14:30',
      follow_up_date: null,
    };
    const { result, calls } = await renderBesideLists(useEditActivity, {
      'PUT /api/activities/12': () => activity({ id: 12, ...changes }),
    });

    await act(() => result.current.mutateAsync({ id: 12, data: changes }));

    expect(calls).toContainEqual({ method: 'PUT', path: '/api/activities/12', body: changes });
    expect(listsRefreshedAfterWrite(calls)).toEqual(SHOWN_WITH_ACTIVITIES);
  });

  it("fails with the server's message", async () => {
    const { result } = await renderBesideLists(useEditActivity, {
      'PUT /api/activities/12': () => failure(404, "That activity doesn't exist."),
    });

    await expect(
      act(() =>
        result.current.mutateAsync({
          id: 12,
          data: { type: 'note', description: 'x', occurred_at: '2026-12-21T14:30' },
        }),
      ),
    ).rejects.toThrow("That activity doesn't exist.");
  });
});

describe('useSetDone', () => {
  it.each([true, false])(
    'posts done=%s for that activity, then refreshes where activities show',
    async (done) => {
      const { result, calls } = await renderBesideLists(useSetDone, {
        'POST /api/activities/5/done': () => activity({ id: 5, done }),
      });

      await act(() => result.current.mutateAsync({ id: 5, done }));

      expect(calls).toContainEqual({
        method: 'POST',
        path: '/api/activities/5/done',
        body: { done },
      });
      expect(listsRefreshedAfterWrite(calls)).toEqual(SHOWN_WITH_ACTIVITIES);
    },
  );

  it("fails with the server's message", async () => {
    const { result } = await renderBesideLists(useSetDone, {
      'POST /api/activities/5/done': () => failure(500, 'The server had a problem.'),
    });

    await expect(act(() => result.current.mutateAsync({ id: 5, done: true }))).rejects.toThrow(
      'The server had a problem.',
    );
  });
});

describe('useDeleteActivity', () => {
  it('deletes that activity, then refreshes where activities show', async () => {
    const { result, calls } = await renderBesideLists(useDeleteActivity, {
      'DELETE /api/activities/8': () => undefined,
    });

    await act(() => result.current.mutateAsync(8));

    expect(calls).toContainEqual({ method: 'DELETE', path: '/api/activities/8', body: undefined });
    expect(listsRefreshedAfterWrite(calls)).toEqual(SHOWN_WITH_ACTIVITIES);
  });

  it("fails with the server's message and refreshes nothing", async () => {
    const { result, calls } = await renderBesideLists(useDeleteActivity, {
      'DELETE /api/activities/8': () => failure(404, "That activity doesn't exist."),
    });

    await expect(act(() => result.current.mutateAsync(8))).rejects.toThrow(
      "That activity doesn't exist.",
    );

    expect(listsRefreshedAfterWrite(calls)).toEqual([]);
  });
});
