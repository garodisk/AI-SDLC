import { CircleExclamationPoint } from 'lucide-react';
import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from 'react';

export type ControlProps = {
  id: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
  'aria-required'?: boolean;
};

/**
 * A labelled form field. It gives the control its id, marks it required, and
 * shows the error under it with an icon, linked by aria-describedby.
 */
export function Field({
  label,
  required,
  error,
  help,
  full,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  help?: ReactNode;
  full?: boolean;
  /** The control, or a function that gets the control's props (for controls inside a Controller). */
  children: ReactElement<Record<string, unknown>> | ((control: ControlProps) => ReactNode);
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const helpId = `${id}-help`;
  const describedBy =
    [error ? errorId : null, help ? helpId : null].filter(Boolean).join(' ') || undefined;
  const controlProps: ControlProps = {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy,
    'aria-required': required || undefined,
  };
  const control =
    typeof children === 'function'
      ? children(controlProps)
      : isValidElement(children)
        ? cloneElement(children, controlProps)
        : children;
  return (
    <div className={`field${full ? ' full' : ''}`} data-invalid={error ? 'true' : undefined}>
      <label htmlFor={id}>
        {label}
        {required && (
          <span className="required" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {control}
      {help && (
        <span className="help" id={helpId}>
          {help}
        </span>
      )}
      {error && (
        <span className="field-error" id={errorId}>
          <CircleExclamationPoint size={14} aria-hidden="true" /> {error}
        </span>
      )}
    </div>
  );
}
