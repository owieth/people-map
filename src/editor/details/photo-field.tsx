'use client';

import { type Person, updatePerson } from '@/model';
import { Button } from '@/ui';
import { useEditorState, useEditorStore } from '../editor-context';
import { focusPanel } from '../focus-when-shown';
import { ChoosePhotoButton } from './choose-photo-button';

/** Shows, chooses and removes the photo. */
export function PhotoField({ person }: { readonly person: Person }) {
  const store = useEditorStore();
  const { photoId } = person;
  const url = useEditorState(({ photoUrls }) =>
    photoId === undefined ? undefined : photoUrls.get(photoId)
  );

  function remove() {
    store.edit(map => updatePerson(map, person.id, { photoId: undefined }));
    // The button is gone with the photo.
    focusPanel();
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      {url !== undefined && (
        // eslint-disable-next-line @next/next/no-img-element -- a local blob needs no optimizing
        <img
          src={url}
          alt={person.name}
          className="size-20 rounded-full border border-line object-cover"
        />
      )}
      <div className="flex flex-wrap gap-2">
        <ChoosePhotoButton personId={person.id} />
        {photoId !== undefined && (
          <Button size="small" variant="quiet" onClick={remove}>
            Remove photo
          </Button>
        )}
      </div>
    </div>
  );
}
