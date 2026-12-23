'use client';

import { useState } from 'react';

/**
 * Text that cannot be saved stays in the field, without touching the document.
 * It is dropped when the saved value changes, for example by an undo. When the
 * caller changes that value too, it passes the new one along with the draft.
 */
export function useFieldDraft<Draft>(
  savedValue: string
): readonly [
  Draft | undefined,
  (draft: Draft | undefined, nextSavedValue?: string) => void,
] {
  const [entry, setEntry] = useState<{
    readonly draft: Draft;
    readonly savedValue: string;
  }>();
  const draft = entry?.savedValue === savedValue ? entry.draft : undefined;
  return [
    draft,
    (next, nextSavedValue = savedValue) =>
      setEntry(
        next === undefined
          ? undefined
          : { draft: next, savedValue: nextSavedValue }
      ),
  ];
}
