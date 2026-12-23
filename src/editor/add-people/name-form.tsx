'use client';

import {
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  useRef,
} from 'react';
import { LIMITS } from '@/model';
import { TextField } from '@/ui';
import { useAfterPress } from './use-after-press';

/** Safari ends the composition just before it sends the key that ended it. */
const COMPOSITION_KEY_CODE = 229;

/** The input for one name. Leaving it is not a way to cancel; Escape is. */
export function NameForm({
  label,
  placeholder,
  name,
  error,
  onNameChange,
  onSubmit,
  onCancel,
  onLeave,
}: {
  readonly label: string;
  readonly placeholder: string;
  readonly name: string;
  readonly error: string | undefined;
  readonly onNameChange: (name: string) => void;
  readonly onSubmit: () => void;
  readonly onCancel: () => void;
  readonly onLeave: () => void;
}) {
  const isComposing = useRef(false);
  const afterPress = useAfterPress();

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit();
  }

  function handleKeyDown(event: KeyboardEvent) {
    // While composing Chinese or Japanese, Enter and Escape belong to the
    // suggestions.
    if (
      isComposing.current ||
      event.nativeEvent.isComposing ||
      event.keyCode === COMPOSITION_KEY_CODE
    ) {
      if (event.key === 'Enter') event.preventDefault();
      return;
    }
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    onCancel();
  }

  function handleBlur(event: FocusEvent) {
    // Also when the whole window loses the focus, which must not close it.
    if (document.activeElement !== event.target) afterPress(onLeave);
  }

  function keepFocus(event: MouseEvent) {
    if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
  }

  return (
    // Pressing the label or the edge must not count as leaving the input.
    // react-doctor-disable-next-line react-doctor/no-noninteractive-element-interactions
    <form
      onSubmit={submit}
      onKeyDown={handleKeyDown}
      onCompositionStart={() => {
        isComposing.current = true;
      }}
      onCompositionEnd={() => {
        isComposing.current = false;
      }}
      onBlur={handleBlur}
      onMouseDown={keepFocus}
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
        onValueChange={onNameChange}
      />
    </form>
  );
}
