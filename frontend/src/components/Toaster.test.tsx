import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { findToastButton } from '../test/render';
import { Toaster, useToast, type ToastMessage } from './Toaster';

function Trigger({ message, label = 'Show' }: { message: ToastMessage; label?: string }) {
  const toast = useToast();
  return (
    <button type="button" onClick={() => toast(message)}>
      {label}
    </button>
  );
}

function renderToaster(message: ToastMessage) {
  render(
    <Toaster>
      <Trigger message={message} />
    </Toaster>,
  );
  return userEvent.setup();
}

describe('Toaster', () => {
  afterEach(() => vi.useRealTimers());

  it('shows a message when asked to', async () => {
    const user = renderToaster({ title: 'Deal saved' });
    expect(screen.queryByText('Deal saved')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show' }));
    expect(await screen.findByText('Deal saved')).toBeInTheDocument();
  });

  it('closes a message with its close button', async () => {
    const user = renderToaster({ title: 'Deal saved' });
    await user.click(screen.getByRole('button', { name: 'Show' }));
    await screen.findByText('Deal saved');
    await user.click(await findToastButton('Close'));
    expect(screen.queryByText('Deal saved')).not.toBeInTheDocument();
  });

  it('runs a message action, such as Undo, when it is pressed', async () => {
    const onClick = vi.fn();
    const user = renderToaster({ title: 'Deal deleted', action: { label: 'Undo', onClick } });
    await user.click(screen.getByRole('button', { name: 'Show' }));
    await user.click(await findToastButton('Undo'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('shows an error message like any other', async () => {
    const user = renderToaster({ title: 'The server had a problem.', tone: 'error' });
    await user.click(screen.getByRole('button', { name: 'Show' }));
    expect(await screen.findByText('The server had a problem.')).toBeInTheDocument();
  });

  it('keeps only the latest three messages', async () => {
    const user = userEvent.setup();
    render(
      <Toaster>
        {[1, 2, 3, 4].map((number) => (
          <Trigger key={number} label={`Show ${number}`} message={{ title: `Message ${number}` }} />
        ))}
      </Toaster>,
    );
    for (const number of [1, 2, 3, 4])
      await user.click(screen.getByRole('button', { name: `Show ${number}` }));
    expect(await screen.findByText('Message 4')).toBeInTheDocument();
    expect(screen.getByText('Message 2')).toBeInTheDocument();
    expect(screen.getByText('Message 3')).toBeInTheDocument();
    expect(screen.queryByText('Message 1')).not.toBeInTheDocument();
  });

  describe('disappearing by itself', () => {
    // Fake timers stall user-event and findBy, so these tests click with fireEvent.
    async function showAndWait(message: ToastMessage, milliseconds: number) {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
      render(
        <Toaster>
          <Trigger message={message} />
        </Toaster>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Show' }));
      expect(screen.getByText(message.title)).toBeInTheDocument();
      await act(async () => vi.advanceTimersByTime(milliseconds));
    }

    it('goes after a few seconds', async () => {
      await showAndWait({ title: 'Deal saved' }, 3500);
      expect(screen.queryByText('Deal saved')).not.toBeInTheDocument();
    });

    it('stays a little longer when it offers an action', async () => {
      const message = { title: 'Deal deleted', action: { label: 'Undo', onClick: vi.fn() } };
      await showAndWait(message, 3500);
      expect(screen.getByText('Deal deleted')).toBeInTheDocument();
      await act(async () => vi.advanceTimersByTime(1500));
      expect(screen.queryByText('Deal deleted')).not.toBeInTheDocument();
    });

    it('stays as long as it is asked to', async () => {
      await showAndWait({ title: 'Saved', duration: 10_000 }, 9_000);
      expect(screen.getByText('Saved')).toBeInTheDocument();
      await act(async () => vi.advanceTimersByTime(1_000));
      expect(screen.queryByText('Saved')).not.toBeInTheDocument();
    });
  });
});

describe('useToast', () => {
  it('does nothing, and does not fail, outside a Toaster', async () => {
    const user = userEvent.setup();
    render(<Trigger message={{ title: 'Deal saved' }} />);
    await user.click(screen.getByRole('button', { name: 'Show' }));
    expect(screen.queryByText('Deal saved')).not.toBeInTheDocument();
  });
});
