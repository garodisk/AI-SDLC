import { useLayoutEffect, useRef } from 'react';

/**
 * Radix gives focus back only to its own Trigger, and these dialogs are opened
 * from ordinary buttons and menus. This remembers what had focus when the dialog
 * opened and gives it back on close, if it's still on the page (a deleted row's
 * button won't be). Pass the result as the dialog content's onCloseAutoFocus.
 *
 * A dialog opened from a menu item remembers the menu's button instead, since the
 * menu, and the item with it, is gone by the time the dialog closes.
 */
export function useReturnFocus(open: boolean) {
  const opener = useRef<Element | null>(null);
  // A layout effect, not an ordinary one: those run after Radix has moved focus into the dialog.
  useLayoutEffect(() => {
    if (open && opener.current === null) opener.current = openerOf(document.activeElement);
  }, [open]);
  return (event: Event) => {
    const element = opener.current;
    opener.current = null;
    if (element instanceof HTMLElement && element.isConnected && element !== document.body) {
      event.preventDefault();
      element.focus();
    }
  };
}

/** The focused element, or for an item in a menu, the button that opened the menu. */
export function openerOf(focused: Element | null): Element | null {
  const menu = focused?.closest('[role="menu"][aria-labelledby]');
  const trigger = menu ? document.getElementById(menu.getAttribute('aria-labelledby')!) : null;
  return trigger ?? focused;
}
