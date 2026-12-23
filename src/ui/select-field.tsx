'use client';

import { Field } from '@base-ui/react/field';
import type { ReactNode } from 'react';
import { cn } from './cn';
import { FIELD_STYLES } from './field-styles';

export interface SelectFieldProps<Value extends string> {
  readonly label: ReactNode;
  readonly labelClassName?: string;
  readonly description?: ReactNode;
  /** Marks the field when the message stands elsewhere. */
  readonly invalid?: boolean;
  readonly value: Value;
  readonly options: readonly {
    readonly value: Value;
    readonly label: string;
  }[];
  readonly onChange: (value: Value) => void;
  readonly className?: string;
}

/** For a few fixed choices: the browser's own list, which also suits phones. */
export function SelectField<Value extends string>({
  label,
  labelClassName,
  description,
  invalid,
  value,
  options,
  onChange,
  className,
}: SelectFieldProps<Value>) {
  function choose(next: string) {
    const option = options.find(candidate => candidate.value === next);
    if (option) onChange(option.value);
  }

  return (
    <Field.Root invalid={invalid} className={cn(FIELD_STYLES.root, className)}>
      <Field.Label className={cn(FIELD_STYLES.label, labelClassName)}>
        {label}
      </Field.Label>
      <Field.Control
        value={value}
        onValueChange={choose}
        className={FIELD_STYLES.control}
        render={
          <select>
            {options.map(option => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        }
      />
      {description !== undefined && (
        <Field.Description className={FIELD_STYLES.description}>
          {description}
        </Field.Description>
      )}
    </Field.Root>
  );
}
