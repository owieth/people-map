'use client';

import {
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
  useState,
} from 'react';
import { LIMITS } from '@/model';
import { TextField } from '@/ui';

/**
 * Enter adds the name and leaves the input ready for the next one. Escape, or
 * Enter without a name, closes it.
 */
export function NameForm({
  label,
  placeholder,
  onAdd,
  onClose,
}: {
  readonly label: string;
  readonly placeholder: string;
  /** Returns a message when the name cannot be used. */
  readonly onAdd: (name: string) => string | undefined;
  readonly onClose: (returnFocus: boolean) => void;
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed === '') {
      onClose(true);
      return;
    }
    const problem = onAdd(trimmed);
    setError(problem);
    if (problem === undefined) setName('');
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
    event.stopPropagation();
    onClose(true);
  }

  function handleBlur(event: FocusEvent) {
    // Also when the whole window loses the focus, which must not close it.
    if (document.activeElement === event.target) return;
    if (name.trim() === '') onClose(false);
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      className="rounded-lg border border-accent bg-card p-2 shadow-md"
    >
      <TextField
        label={label}
        labelClassName="text-accent max-w-52 truncate"
        className="w-52"
        controlClassName="h-9 pointer-coarse:h-11"
        placeholder={placeholder}
        autoFocus
        enterKeyHint="done"
        maxLength={LIMITS.shortText}
        value={name}
        error={error}
        onValueChange={value => {
          setName(value);
          setError(undefined);
        }}
      />
    </form>
  );
}
