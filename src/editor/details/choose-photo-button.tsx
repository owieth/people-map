'use client';

import { type ChangeEvent, useRef } from 'react';
import type { PersonId } from '@/model';
import { Button } from '@/ui';
import { useEditorState, useEditorStore } from '../editor-context';

/** Opens the file picker, then the crop dialog. */
export function ChoosePhotoButton({
  personId,
}: {
  readonly personId: PersonId;
}) {
  const store = useEditorStore();
  const hasPhoto = useEditorState(({ document }) =>
    document.people.some(({ id, photoId }) => id === personId && photoId)
  );
  const inputRef = useRef<HTMLInputElement>(null);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.currentTarget.files ?? [])];
    // Choosing the same file again would otherwise do nothing.
    event.currentTarget.value = '';
    if (files.length > 0) store.requestPhoto({ files, personId });
  }

  return (
    <>
      <Button size="small" onClick={() => inputRef.current?.click()}>
        {hasPhoto ? 'Change photo' : 'Add photo'}
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        aria-label="Photo"
        hidden
        onChange={choose}
      />
    </>
  );
}
