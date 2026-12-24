import * as AlertDialog from '@radix-ui/react-dialog';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { api, KEYS } from '../api/client';
import type { DeleteImpact } from '../api/organizations';
import { plural } from '../lib/format';
import { useReturnFocus } from './useReturnFocus';

export type DeletableKind = 'organization' | 'contact' | 'deal';

/** The spec's delete message, with counts. Says "their", since the app doesn't know anyone's pronouns. */
export function deleteMessage(kind: DeletableKind, name: string, impact: DeleteImpact): string {
  const { contacts = 0, deals = 0, activities = 0 } = impact;
  const parts: string[] = [];
  if (kind === 'organization') {
    if (deals > 0) {
      const theirs = deals === 1 ? 'its' : 'their';
      parts.push(
        activities > 0
          ? `Its ${plural(deals, 'deal')} and ${theirs} ${plural(activities, 'activity', 'activities')} will also be deleted.`
          : `Its ${plural(deals, 'deal')} will also be deleted.`,
      );
    }
    if (contacts > 0) {
      parts.push(`Its ${plural(contacts, 'contact')} will be kept, with no organization.`);
    }
  } else if (kind === 'contact') {
    if (activities > 0)
      parts.push(`Their ${plural(activities, 'activity', 'activities')} will also be deleted.`);
    if (deals > 0) parts.push(`${plural(deals, 'deal')} will be kept, with no main contact.`);
  } else if (activities > 0) {
    parts.push(`Its ${plural(activities, 'activity', 'activities')} will also be deleted.`);
  }
  return parts.length
    ? `Delete ${name}? ${parts.join(' ')}`
    : `Delete ${name}? This can't be undone.`;
}

const PATHS: Record<DeletableKind, string> = {
  organization: 'organizations',
  contact: 'contacts',
  deal: 'deals',
};

/**
 * Asks before deleting. For organizations, contacts and deals it loads the
 * delete impact first; for anything else, pass `message` instead.
 */
export function ConfirmDeleteDialog({
  open,
  onOpenChange,
  kind,
  id,
  name,
  message,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind?: DeletableKind;
  id?: number;
  name?: string;
  message?: string;
  onConfirm: () => Promise<unknown>;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const impact = useQuery({
    queryKey: [...KEYS.deleteImpact, kind, id],
    queryFn: () => api<DeleteImpact>(`/api/${PATHS[kind!]}/${id}/delete-impact`),
    enabled: open && !!kind && id !== undefined,
    staleTime: 0,
    gcTime: 0,
  });

  const text =
    message ?? (impact.data && kind && name ? deleteMessage(kind, name, impact.data) : null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const returnFocus = useReturnFocus(open);
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        setError(null);
        onOpenChange(next);
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="overlay" />
        <AlertDialog.Content
          className="dialog narrow"
          role="alertdialog"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cancelRef.current?.focus();
          }}
          onCloseAutoFocus={returnFocus}
        >
          <AlertDialog.Title>Delete {kind ?? 'this'}?</AlertDialog.Title>
          <AlertDialog.Description className="confirm-text">
            {text ?? (impact.error ? impact.error.message : 'Checking what else this affects…')}
          </AlertDialog.Description>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            <AlertDialog.Close asChild>
              <button type="button" className="btn btn-secondary" ref={cancelRef}>
                Cancel
              </button>
            </AlertDialog.Close>
            <button
              type="button"
              className="btn btn-danger"
              onClick={confirm}
              disabled={busy || !text}
            >
              {busy ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
