'use client';

import { type Person, updatePerson } from '@/model';
import { Button } from '@/ui';
import { useEditorState, useEditorStore } from '../editor-context';
import { focusPanel } from '../focus-when-shown';

/** Shows and removes the photo. Choosing one belongs to the crop dialog (#14). */
export function PhotoField({ person }: { readonly person: Person }) {
  const store = useEditorStore();
  const { photoId } = person;
  const url = useEditorState(({ photoUrls }) =>
    photoId === undefined ? undefined : photoUrls.get(photoId)
  );
  if (photoId === undefined) return null;

  function remove() {
    store.edit(map => updatePerson(map, person.id, { photoId: undefined }));
    // The button is gone with the photo.
    focusPanel();
  }

  return (
    <div className="flex items-center gap-4">
      {url !== undefined && (
        // eslint-disable-next-line @next/next/no-img-element -- a local blob needs no optimizing
        <img
          src={url}
          alt={person.name}
          className="size-20 rounded-full border border-line object-cover"
        />
      )}
      <Button size="small" onClick={remove}>
        Remove photo
      </Button>
    </div>
  );
}
