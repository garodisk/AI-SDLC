import { Moon, Sun } from 'lucide-react';
import { useSaveTheme } from '../api/settings';
import { otherTheme, useTheme } from '../lib/theme';
import { useToast } from './Toaster';

/** Switches between light and dark. The icon is the mode now showing. */
export function ThemeToggle() {
  const theme = useTheme();
  const next = otherTheme(theme);
  const save = useSaveTheme();
  const toast = useToast();
  const Icon = theme === 'dark' ? Moon : Sun;
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label="Dark mode"
      aria-pressed={theme === 'dark'}
      title={`Switch to ${next} mode`}
      onClick={() =>
        save.mutate(next, {
          onError: (problem) =>
            toast({ title: `Couldn't save your choice: ${problem.message}`, tone: 'error' }),
        })
      }
    >
      <Icon size={16} aria-hidden="true" />
    </button>
  );
}
