'use client';

import { Field } from '@base-ui/react/field';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from './cn';
import { FIELD_STYLES } from './field-styles';

export interface TextFieldProps extends Omit<
  ComponentProps<typeof Field.Control>,
  'className'
> {
  readonly label: ReactNode;
  readonly labelClassName?: string;
  /** A short explanation under the field. */
  readonly description?: ReactNode;
  /** Only for an invalid value. Focus the field when it appears, so it is announced. */
  readonly error?: string;
  /** Marks the field when the message stands elsewhere. */
  readonly invalid?: boolean;
  /** Several lines; Enter starts a new one. */
  readonly multiline?: boolean;
  readonly className?: string;
  /** For the input itself. */
  readonly controlClassName?: string;
}

export function TextField({
  label,
  labelClassName,
  description,
  error,
  invalid = error !== undefined,
  multiline = false,
  className,
  controlClassName,
  ...props
}: TextFieldProps) {
  return (
    <Field.Root invalid={invalid} className={cn(FIELD_STYLES.root, className)}>
      <Field.Label className={cn(FIELD_STYLES.label, labelClassName)}>
        {label}
      </Field.Label>
      <Field.Control
        autoComplete="off"
        render={multiline ? <textarea rows={3} /> : undefined}
        className={cn(
          FIELD_STYLES.control,
          multiline && 'h-auto min-h-24 py-2',
          controlClassName
        )}
        {...props}
      />
      {description !== undefined && (
        <Field.Description className={FIELD_STYLES.description}>
          {description}
        </Field.Description>
      )}
      <Field.Error match={error !== undefined} className={FIELD_STYLES.error}>
        {error}
      </Field.Error>
    </Field.Root>
  );
}
