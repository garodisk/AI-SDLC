import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SESSION_STORAGE_KEY, type StoredSession } from './lib/session';
import { APP_ROUTES } from './test/appData';
import { fakeApi } from './test/render';

// Importing main loads the whole app, which takes a while on a slow or busy machine.
const TIME_TO_LOAD_THE_APP = 30_000;

describe('main', () => {
  it(
    'starts the app in the page, on the dashboard',
    async () => {
      document.body.innerHTML = '<div id="root"></div>';
      fakeApi(APP_ROUTES);
      const signedIn: StoredSession = {
        access_token: 'access-test',
        expires_at: Date.now() / 1000 + 3600,
      };
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(signedIn));

      await import('./main');

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Dashboard' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('navigation', { name: 'Sections' })).toBeInTheDocument();
      expect(await screen.findByText('No follow-ups due in the next 7 days.')).toBeInTheDocument();
    },
    TIME_TO_LOAD_THE_APP,
  );
});
