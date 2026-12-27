import * as Menu from '@radix-ui/react-dropdown-menu';
import { Check, LogOut, Monitor, Moon, Sun, User, type LucideIcon } from 'lucide-react';
import { useId } from 'react';
import { useMe } from '../api/auth';
import { useSaveTheme } from '../api/settings';
import { signOut } from '../lib/session';
import { isThemeChoice, useThemeChoice, type ThemeChoice } from '../lib/theme';
import { useToast } from './Toaster';

const CHOICES: { value: ThemeChoice; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

/**
 * The person's initials, in the top bar's right corner. Pressing it opens a menu with their
 * name and email, the theme choices and Sign out. Until the person is known, the button shows
 * a plain person icon, and the menu still offers the theme and Sign out.
 */
export function UserMenu() {
  const me = useMe().data;
  const choice = useThemeChoice();
  const save = useSaveTheme();
  const toast = useToast();
  const themeHeading = useId();

  function choose(value: string) {
    if (!isThemeChoice(value) || value === choice) return;
    save.mutate(value, {
      onError: (problem) =>
        toast({ title: `Couldn't save your choice: ${problem.message}`, tone: 'error' }),
    });
  }

  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <button type="button" className="btn btn-secondary user-button" aria-label="User menu">
          {me ? me.initials : <User size={18} aria-hidden="true" />}
        </button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="menu user-menu" align="end" sideOffset={4}>
          {me && (
            <>
              <Menu.Label className="user-person">
                <span className="user-person-name">{me.name}</span>
                <span className="user-person-email">{me.email}</span>
              </Menu.Label>
              <Menu.Separator className="menu-sep" />
            </>
          )}
          <Menu.Label className="menu-label" id={themeHeading}>
            Theme
          </Menu.Label>
          <Menu.RadioGroup value={choice} onValueChange={choose} aria-labelledby={themeHeading}>
            {CHOICES.map(({ value, label, icon: Icon }) => (
              <Menu.RadioItem key={value} value={value} className="menu-item">
                <Icon size={14} aria-hidden="true" />
                {label}
                <Menu.ItemIndicator className="menu-check">
                  <Check size={14} aria-hidden="true" />
                </Menu.ItemIndicator>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
          <Menu.Separator className="menu-sep" />
          <Menu.Item className="menu-item" onSelect={() => void signOut()}>
            <LogOut size={14} aria-hidden="true" />
            Sign out
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
