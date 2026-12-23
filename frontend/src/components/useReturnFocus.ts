import { useRef } from 'react';

/**
 * Radix gives focus back only to its own Trigger, and these dialogs are opened
 * from ordinary buttons and menus. This remembers what had focus when the dialog
 * opened and gives it back on close, if it's still on the page (a deleted row's
 * button won't be). Pass the result as the dialog content's onCloseAutoFocus.
 */
export function useReturnFocus(open: boolean) {
  const opener = useRef<Element | null>(null);
  // Read during render: by the time effects run, Radix has already moved focus.
  if (open && opener.current === null) opener.current = document.activeElement;
  return (event: Event) => {
    const element = opener.current;
    opener.current = null;
    if (element instanceof HTMLElement && element.isConnected && element !== document.body) {
      event.preventDefault();
      element.focus();
    }
  };
}
