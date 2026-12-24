import * as Toast from '@radix-ui/react-toast';
import { X } from 'lucide-react';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

export interface ToastMessage {
  title: string;
  tone?: 'normal' | 'error';
  action?: { label: string; onClick: () => void };
  duration?: number;
}

const ToastContext = createContext<(message: ToastMessage) => void>(() => {});

/** Short confirmations ("Deal saved"), errors, and Undo. */
export function useToast() {
  return useContext(ToastContext);
}

export function Toaster({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<(ToastMessage & { id: number })[]>([]);
  const show = useCallback((message: ToastMessage) => {
    setMessages((current) => [
      ...current.slice(-2),
      { ...message, id: Date.now() + Math.random() },
    ]);
  }, []);
  const remove = (id: number) => setMessages((current) => current.filter((m) => m.id !== id));

  return (
    <ToastContext.Provider value={show}>
      <Toast.Provider swipeDirection="right" label="Notification">
        {children}
        {messages.map((message) => (
          <Toast.Root
            key={message.id}
            className={`toast ${message.tone === 'error' ? 'error' : ''}`}
            duration={message.duration ?? (message.action ? 5000 : 3500)}
            type={message.tone === 'error' ? 'foreground' : 'background'}
            onOpenChange={(open) => !open && remove(message.id)}
          >
            <Toast.Title className="toast-title">{message.title}</Toast.Title>
            {message.action && (
              <Toast.Action asChild altText={message.action.label}>
                <button type="button" onClick={message.action.onClick}>
                  {message.action.label}
                </button>
              </Toast.Action>
            )}
            <Toast.Close className="close" aria-label="Close">
              <X size={16} />
            </Toast.Close>
          </Toast.Root>
        ))}
        <Toast.Viewport className="toasts" />
      </Toast.Provider>
    </ToastContext.Provider>
  );
}
