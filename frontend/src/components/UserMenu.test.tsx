import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Me } from '../api/auth';
import { signOut } from '../lib/session';
import { getChoice, getMode, setChoice, THEME_CACHE_KEY, type ThemeChoice } from '../lib/theme';
import { setDeviceDark } from '../test-setup';
import { failure, fakeApi, renderWithApp, type Routes } from '../test/render';
import { UserMenu } from './UserMenu';

vi.mock('../lib/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/session')>()),
  signOut: vi.fn(),
}));

beforeEach(() => vi.mocked(signOut).mockClear());

const MAYA: Me = { id: 'u-1', email: 'maya.chen@acme.com', name: 'Maya Chen', initials: 'MC' };

function setUp(routes: Routes = {}) {
  const calls = fakeApi({
    'GET /api/me': () => MAYA,
    'PUT /api/settings': (body) => body,
    ...routes,
  });
  renderWithApp(<UserMenu />);
  const user = userEvent.setup();
  const button = () => screen.getByRole('button', { name: 'User menu' });
  const open = async () => {
    await user.click(button());
    return screen.findByRole('menu');
  };
  const saved = () => calls.filter(({ method }) => method === 'PUT').map(({ body }) => body);
  return { calls, user, button, open, saved };
}

const radio = (name: string) => screen.getByRole('menuitemradio', { name });

describe('the button', () => {
  it("shows the person's initials, and is called User menu", async () => {
    const { button } = setUp();

    await waitFor(() => expect(button()).toHaveTextContent('MC'));
  });

  it('shows no initials until the person is known, and the menu still works', async () => {
    const { button, open } = setUp({ 'GET /api/me': () => new Promise(() => {}) });

    expect(button()).toHaveTextContent('');
    const menu = await open();

    expect(within(menu).queryByText('Maya Chen')).not.toBeInTheDocument();
    expect(within(menu).getAllByRole('menuitemradio')).toHaveLength(3);
    expect(within(menu).getByRole('menuitem', { name: 'Sign out' })).toBeInTheDocument();
  });

  it('shows no initials, and does not fail, when the person cannot be loaded', async () => {
    const { button, open, calls } = setUp({ 'GET /api/me': () => failure(500, 'Nope.') });
    await waitFor(() => expect(calls.some(({ path }) => path === '/api/me')).toBe(true));
    expect(button()).toHaveTextContent('');

    const menu = await open();

    expect(within(menu).queryByText(/@/)).not.toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Sign out' })).toBeInTheDocument();
  });
});

describe('the menu', () => {
  it('is closed until the button is pressed', async () => {
    const { open } = setUp();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    const menu = await open();

    expect(menu).toBeInTheDocument();
    expect(menu).toHaveAccessibleName('User menu');
  });

  it('shows the name, with the email under it, apart from the choices', async () => {
    const { open, button } = setUp();
    await waitFor(() => expect(button()).toHaveTextContent('MC'));

    const menu = await open();

    expect(within(menu).getByText('Maya Chen')).toBeInTheDocument();
    expect(within(menu).getByText('maya.chen@acme.com')).toBeInTheDocument();
    const choices = within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.textContent);
    expect(choices).toEqual(['Sign out']);
  });

  it('offers Light, Dark and System under a Theme heading, then Sign out', async () => {
    const { open } = setUp();

    const menu = await open();

    const theme = within(menu).getByRole('group', { name: 'Theme' });
    expect(
      within(theme)
        .getAllByRole('menuitemradio')
        .map((item) => item.textContent),
    ).toEqual(['Light', 'Dark', 'System']);
    expect(within(menu).getByRole('menuitem', { name: 'Sign out' })).toBeInTheDocument();
  });

  it.each<[ThemeChoice, string]>([
    ['light', 'Light'],
    ['dark', 'Dark'],
    ['system', 'System'],
  ])('puts the check on %s when that is the choice', async (choice, label) => {
    setChoice(choice);
    const { open } = setUp();

    await open();

    for (const name of ['Light', 'Dark', 'System']) {
      expect(radio(name)).toHaveAttribute('aria-checked', String(name === label));
    }
    for (const name of ['Light', 'Dark', 'System']) {
      const hasCheck = radio(name).querySelector('.lucide-check') !== null;
      expect(hasCheck, `${name} has a check`).toBe(name === label);
    }
  });
});

describe('choosing a theme', () => {
  it('applies Dark at once, saves it, and closes the menu', async () => {
    const { open, user, saved } = setUp();
    await open();

    await user.click(radio('Dark'));

    expect(getChoice()).toBe('dark');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem(THEME_CACHE_KEY)).toBe('dark');
    await waitFor(() => expect(saved()).toEqual([{ theme: 'dark' }]));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('moves the check to the new choice the next time the menu opens', async () => {
    const { open, user } = setUp();
    await open();
    await user.click(radio('Dark'));

    await open();

    expect(radio('Dark')).toHaveAttribute('aria-checked', 'true');
    expect(radio('Light')).toHaveAttribute('aria-checked', 'false');
  });

  it("shows the device's setting for System, and follows it while the app is open", async () => {
    setChoice('dark');
    const { open, user, saved } = setUp();
    await open();

    await user.click(radio('System'));
    expect(getMode()).toBe('light');
    act(() => setDeviceDark(true));

    expect(getMode()).toBe('dark');
    expect(getChoice()).toBe('system');
    await waitFor(() => expect(saved()).toEqual([{ theme: 'system' }]));
  });

  it('saves nothing when the current choice is chosen again', async () => {
    setChoice('dark');
    const { open, user, saved } = setUp();
    await open();

    await user.click(radio('Dark'));

    expect(saved()).toEqual([]);
    expect(getChoice()).toBe('dark');
  });

  it('goes back to the old choice, and says why, when the save fails', async () => {
    setChoice('light');
    const { open, user } = setUp({
      'PUT /api/settings': () => failure(500, 'The server had a problem.'),
    });
    await open();

    await user.click(radio('Dark'));

    expect(await screen.findByText(/Couldn't save your choice/)).toHaveTextContent(
      "Couldn't save your choice: The server had a problem.",
    );
    expect(getChoice()).toBe('light');
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(localStorage.getItem(THEME_CACHE_KEY)).toBe('light');
    await open();
    expect(radio('Light')).toHaveAttribute('aria-checked', 'true');
  });
});

describe('Sign out', () => {
  it('ends the session', async () => {
    const { open, user } = setUp();
    const menu = await open();

    await user.click(within(menu).getByRole('menuitem', { name: 'Sign out' }));

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});

describe('by keyboard', () => {
  it.each([['{Enter}'], [' ']])('opens with %j, and moves with the arrow keys', async (key) => {
    const { user, button } = setUp();
    button().focus();

    await user.keyboard(key);

    await screen.findByRole('menu');
    await waitFor(() => expect(radio('Light')).toHaveFocus());
    await user.keyboard('{ArrowDown}');
    expect(radio('Dark')).toHaveFocus();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Sign out' })).toHaveFocus();
  });

  it('chooses a theme with Enter', async () => {
    const { user, button, saved } = setUp();
    button().focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('menu');

    await user.keyboard('{ArrowDown}{Enter}');

    expect(getChoice()).toBe('dark');
    await waitFor(() => expect(saved()).toEqual([{ theme: 'dark' }]));
  });

  it('signs out with Enter on Sign out', async () => {
    const { user, button } = setUp();
    button().focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('menu');

    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}');

    expect(signOut).toHaveBeenCalled();
  });

  it('closes on Escape, and gives the focus back to the button', async () => {
    const { user, button } = setUp();
    button().focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('menu');

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button()).toHaveFocus();
  });
});
