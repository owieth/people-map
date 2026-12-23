'use client';

import { useState } from 'react';

/**
 * Text that cannot be saved stays in the field, without touching the document.
 * It is dropped when the saved value changes, for example by an undo.
 */
export function useFieldDraft<Draft>(
  savedValue: string
): readonly [Draft | undefined, (draft: Draft | undefined) => void] {
  const [entry, setEntry] = useState<{
    readonly draft: Draft;
    readonly savedValue: string;
  }>();
  const draft = entry?.savedValue === savedValue ? entry.draft : undefined;
  return [
    draft,
    next =>
      setEntry(next === undefined ? undefined : { draft: next, savedValue }),
  ];
}
