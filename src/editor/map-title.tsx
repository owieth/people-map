'use client';

import { useState } from 'react';
import { LIMITS, renameMap } from '@/model';
import { TextField } from '@/ui';
import { useEditorState, useEditorStore } from './editor-context';

export function MapTitle() {
  const store = useEditorStore();
  const title = useEditorState(state => state.document.title);
  /** Only while the typed text is not a valid title. */
  const [invalidDraft, setInvalidDraft] = useState<string>();

  function change(text: string) {
    const problem = store.edit(map => renameMap(map, text), { field: 'title' });
    setInvalidDraft(problem ? text : undefined);
  }

  return (
    <TextField
      label="Map title"
      labelClassName="sr-only"
      className="w-full max-w-md"
      controlClassName="border-transparent bg-transparent font-serif text-lg font-semibold hover:border-line focus:bg-card"
      maxLength={LIMITS.shortText}
      value={invalidDraft ?? title}
      error={invalidDraft === undefined ? undefined : 'A map needs a title.'}
      onValueChange={change}
      onBlur={() => {
        store.endField();
        setInvalidDraft(undefined);
      }}
    />
  );
}
