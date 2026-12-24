import * as Popover from '@radix-ui/react-popover';
import { Command } from 'cmdk';
import { ChevronsUpDown } from 'lucide-react';
import { forwardRef, useId, useState } from 'react';

export interface Option {
  value: number;
  label: string;
  hint?: string;
}

/** A searchable dropdown (Radix Popover + cmdk), for picking an organization or a contact. */
export const Combobox = forwardRef<
  HTMLButtonElement,
  {
    value: number | null | undefined;
    onChange: (value: number | null) => void;
    options: Option[];
    placeholder: string;
    noneLabel?: string;
    disabled?: boolean;
    emptyText?: string;
    id?: string;
    'aria-invalid'?: boolean;
    'aria-describedby'?: string;
    'aria-required'?: boolean;
  }
>(function Combobox(
  { value, onChange, options, placeholder, noneLabel, disabled, emptyText, ...rest },
  ref,
) {
  const [open, setOpen] = useState(false);
  // The popup holds the search box and the listbox; the trigger announces and controls it.
  const popupId = useId();
  const selected = options.find((option) => option.value === value);
  const choose = (next: number | null) => {
    onChange(next);
    setOpen(false);
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="combo-trigger"
          ref={ref}
          disabled={disabled}
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? popupId : undefined}
          {...rest}
        >
          <span className={selected ? '' : 'placeholder'}>{selected?.label ?? placeholder}</span>
          <ChevronsUpDown size={15} className="muted" aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content id={popupId} className="combo" align="start" sideOffset={4}>
          <Command label={placeholder}>
            <Command.Input placeholder="Search…" />
            <Command.List>
              <Command.Empty>{emptyText ?? 'No matches.'}</Command.Empty>
              {noneLabel && (
                <Command.Item value={`__none ${noneLabel}`} onSelect={() => choose(null)}>
                  <span className="muted">{noneLabel}</span>
                </Command.Item>
              )}
              {options.map((option) => (
                <Command.Item
                  key={option.value}
                  value={`${option.label} ${option.value}`}
                  onSelect={() => choose(option.value)}
                >
                  <span>{option.label}</span>
                  {option.hint && <span className="hint">{option.hint}</span>}
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
});
