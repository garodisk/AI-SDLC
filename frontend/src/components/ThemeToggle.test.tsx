import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { setTheme } from '../lib/theme';
import { failure, fakeApi, renderWithApp } from '../test/render';
import { ThemeToggle } from './ThemeToggle';

const toggle = () => screen.getByRole('button', { name: 'Dark mode' });

function savingWorks() {
  return fakeApi({ 'PUT /api/settings': (body) => body });
}

describe('ThemeToggle', () => {
  it('has an accessible label, and shows light as the mode now showing', () => {
    renderWithApp(<ThemeToggle />);
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows dark when the page is in dark mode', () => {
    setTheme('dark');
    renderWithApp(<ThemeToggle />);
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
  });

  it('switches the page to dark on a click, and back to light on the next', async () => {
    savingWorks();
    const user = userEvent.setup();
    renderWithApp(<ThemeToggle />);

    await user.click(toggle());
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-pressed', 'true'));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');

    await user.click(toggle());
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-pressed', 'false'));
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  });

  it.each(['{Enter}', ' '])('works from the keyboard with %j', async (key) => {
    savingWorks();
    const user = userEvent.setup();
    renderWithApp(<ThemeToggle />);

    await user.tab();
    expect(toggle()).toHaveFocus();
    await user.keyboard(key);

    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-theme', 'dark'));
  });

  it('saves the new mode to the backend', async () => {
    const calls = savingWorks();
    renderWithApp(<ThemeToggle />);

    await userEvent.setup().click(toggle());

    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'PUT',
        path: '/api/settings',
        body: { theme: 'dark' },
      }),
    );
  });

  it('goes back to the old mode, and says why, when the save fails', async () => {
    fakeApi({ 'PUT /api/settings': () => failure(500, 'The server had a problem.') });
    renderWithApp(<ThemeToggle />);

    await userEvent.setup().click(toggle());

    expect(await screen.findByText(/Couldn't save your choice/)).toHaveTextContent(
      "Couldn't save your choice: The server had a problem.",
    );
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  });

  it('follows a mode set from somewhere else', () => {
    renderWithApp(<ThemeToggle />);
    act(() => setTheme('dark'));
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
  });
});
