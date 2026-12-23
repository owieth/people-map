'use client';

import { Field } from '@base-ui/react/field';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from './cn';

export interface TextFieldProps extends Omit<
  ComponentProps<typeof Field.Control>,
  'className'
> {
  readonly label: ReactNode;
  readonly labelClassName?: string;
  /** Only for an invalid value. Focus the field when it appears, so it is announced. */
  readonly error?: string;
  readonly className?: string;
}

export function TextField({
  label,
  labelClassName,
  error,
  className,
  ...props
}: TextFieldProps) {
  return (
    <Field.Root
      invalid={error !== undefined}
      className={cn('flex min-w-0 flex-col gap-1.5', className)}
    >
      <Field.Label className={cn('text-sm font-semibold', labelClassName)}>
        {label}
      </Field.Label>
      <Field.Control
        autoComplete="off"
        className="h-11 w-full rounded-md border border-line bg-card px-3 text-base text-ink placeholder:text-ink-muted focus:outline-2 focus:-outline-offset-1 focus:outline-accent data-invalid:border-danger"
        {...props}
      />
      <Field.Error match={error !== undefined} className="text-sm text-danger">
        {error}
      </Field.Error>
    </Field.Root>
  );
}
