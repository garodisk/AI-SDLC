import * as Dialog from '@radix-ui/react-dialog';
import { CircleExclamationPoint } from 'lucide-react';
import type { FormEventHandler, ReactNode } from 'react';
import { useReturnFocus } from './useReturnFocus';

/**
 * Radix's own first-field focus would also select the text in it, so an edit
 * form's name would be replaced by the first key typed. This leaves the caret
 * after the text instead.
 */
function focusFirstField(event: Event) {
  const field = (event.currentTarget as HTMLElement).querySelector<HTMLElement>(
    'input, select, textarea',
  );
  if (!field) return;
  event.preventDefault();
  field.focus();
}

/**
 * A form in a dialog: title, fields, Save and Cancel. It opens with focus in the
 * first field. Escape cancels; Enter in a single-line field saves (the browser
 * submits the form). Radix traps focus, and on close focus goes back to whatever
 * opened the dialog.
 */
export function FormDialog({
  open,
  onOpenChange,
  title,
  onSubmit,
  saving,
  error,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  saving?: boolean;
  error?: string | null;
  children: ReactNode;
}) {
  const returnFocus = useReturnFocus(open);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className="dialog"
          aria-describedby={undefined}
          onOpenAutoFocus={focusFirstField}
          onCloseAutoFocus={returnFocus}
        >
          <Dialog.Title>{title}</Dialog.Title>
          <form onSubmit={onSubmit} noValidate>
            <div className="form-grid" style={{ marginTop: 16 }}>
              {children}
            </div>
            {error && (
              <p className="form-error" role="alert">
                <CircleExclamationPoint size={16} /> {error}
              </p>
            )}
            <div className="dialog-actions">
              <Dialog.Close asChild>
                <button type="button" className="btn btn-secondary">
                  Cancel
                </button>
              </Dialog.Close>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
