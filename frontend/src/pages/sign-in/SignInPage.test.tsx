import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { SESSION_STORAGE_KEY, startSession } from '../../lib/session';
import { failure, fakeApi, renderWithApp } from '../../test/render';
import { SignInPage } from './SignInPage';

const TEST_CONFIG = { mode: 'test', supabase_url: null, publishable_key: null };
const SIGNED_IN = { access_token: 'access-test', expires_in: 3600 };

let stopSession = () => {};

afterEach(() => {
  stopSession();
  stopSession = () => {};
});

/** The sign-in screen, on a page where the session has been looked at and nobody is signed in. */
function renderSignInPage(routes: Parameters<typeof fakeApi>[0] = {}) {
  const calls = fakeApi({ 'GET /api/config': () => TEST_CONFIG, ...routes });
  stopSession = startSession();
  renderWithApp(<SignInPage />);
  return { calls, user: userEvent.setup() };
}

async function fillIn(user: ReturnType<typeof userEvent.setup>, email: string, password: string) {
  await user.type(screen.getByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), password);
}

function signedInSession() {
  const raw = localStorage.getItem(SESSION_STORAGE_KEY);
  return raw ? JSON.parse(raw) : null;
}

describe('SignInPage', () => {
  it('has a title, labelled fields and a button, and says there is no sign-up', () => {
    renderSignInPage();

    expect(screen.getByText('Accountable')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(
      screen.getByText(
        "There's no sign-up. Ask whoever runs Accountable for your team to add you.",
      ),
    ).toBeInTheDocument();
  });

  it('has no link to sign up or to reset a password', () => {
    renderSignInPage();

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /sign up|reset|forgot/i })).not.toBeInTheDocument();
  });

  it('asks for both fields, without asking the server, when they are empty', async () => {
    const { calls, user } = renderSignInPage();

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter your email.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Enter your email.');
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(calls).toEqual([]);
  });

  it('asks only for what is missing', async () => {
    const { user } = renderSignInPage();
    await user.type(screen.getByLabelText('Email'), 'test@accountable.test');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter your password.')).toBeInTheDocument();
    expect(screen.queryByText('Enter your email.')).not.toBeInTheDocument();
  });

  it('treats an email of only spaces as empty', async () => {
    const { user } = renderSignInPage();
    await fillIn(user, '   ', 'test');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter your email.')).toBeInTheDocument();
  });

  it('signs in when Enter is pressed in the password field', async () => {
    const { calls, user } = renderSignInPage({ 'POST /api/test-sign-in': () => SIGNED_IN });
    await user.type(screen.getByLabelText('Email'), ' test@accountable.test ');

    await user.type(screen.getByLabelText('Password'), 'test{Enter}');

    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeEnabled();
    expect(calls.find(({ path }) => path === '/api/test-sign-in')?.body).toEqual({
      email: 'test@accountable.test',
      password: 'test',
    });
    expect(signedInSession()?.access_token).toBe('access-test');
  });

  it('signs in when Enter is pressed in the email field', async () => {
    const { user } = renderSignInPage({ 'POST /api/test-sign-in': () => SIGNED_IN });
    await user.type(screen.getByLabelText('Password'), 'test');

    await user.type(screen.getByLabelText('Email'), 'test@accountable.test{Enter}');

    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeEnabled();
    expect(signedInSession()?.access_token).toBe('access-test');
  });

  it('shows "Signing in…" on a disabled button while it checks', async () => {
    let answer!: () => void;
    const held = new Promise<typeof SIGNED_IN>((resolve) => {
      answer = () => resolve(SIGNED_IN);
    });
    const { user } = renderSignInPage({ 'POST /api/test-sign-in': () => held });
    await fillIn(user, 'test@accountable.test', 'test');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('button', { name: 'Signing in…' })).toBeDisabled();
    answer();
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it("says the email and password don't match, under the button, and lets them try again", async () => {
    let correct = false;
    const { user } = renderSignInPage({
      'POST /api/test-sign-in': () =>
        correct ? SIGNED_IN : failure(401, "That email and password don't match."),
    });
    await fillIn(user, 'test@accountable.test', 'wrong');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "That email and password don't match.",
    );
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
    expect(screen.getByLabelText('Email')).toHaveValue('test@accountable.test');
    expect(screen.getByLabelText('Password')).toHaveFocus();
    expect(screen.queryByText('Enter your password.')).not.toBeInTheDocument();

    correct = true;
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeEnabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(signedInSession()?.access_token).toBe('access-test');
  });

  it('says so when the sign-in service cannot be reached', async () => {
    const { user } = renderSignInPage({
      'POST /api/test-sign-in': () => {
        throw new TypeError('Failed to fetch');
      },
    });
    await fillIn(user, 'test@accountable.test', 'test');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't reach the sign-in service. Check your internet connection and try again.",
    );
    expect(signedInSession()).toBeNull();
  });
});
