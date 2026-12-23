'use client';

import { useEffect, useRef, useState } from 'react';
import type { PersonId } from '@/model';
import { Dialog } from '@/ui';
import { useEditorState, useEditorStore } from '../editor-context';
import type { PhotoRequest } from '../editor-store';
import { focusMap, focusPanel } from '../focus-when-shown';
import { listenForPastedPhotos } from './pasted-photos';
import { PhotoStep } from './photo-step';

/**
 * The crop dialog, always mounted while a map is open. It shows while the editor
 * state has a `photoRequest`. Anything that takes a file calls `requestPhoto`.
 */
export function PhotoImport() {
  const store = useEditorStore();
  const request = useEditorState(state => state.photoRequest);
  useEffect(() => listenForPastedPhotos(store), [store]);
  return request && <PhotoDialog request={request} />;
}

/** The map takes it when a card or button is gone, or nothing had it. */
function returnFocus(element: Element | null): void {
  const canFocus =
    element instanceof HTMLElement || element instanceof SVGElement;
  if (canFocus && element.isConnected && element !== document.body)
    element.focus();
  else focusMap();
}

function PhotoDialog({ request }: { readonly request: PhotoRequest }) {
  const store = useEditorStore();
  const [index, setIndex] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  // Read before the dialog takes the focus. It never opens on a server.
  // react-doctor-disable-next-line react-doctor/no-unguarded-browser-global-in-render-or-hook-init
  const [lastFocus] = useState(() => document.activeElement);
  const lastAdded = useRef<PersonId>(null);
  const person = useEditorState(({ document }) =>
    document.people.find(({ id }) => id === request.personId)
  );
  // A person has one photo.
  const files = request.personId ? request.files.slice(0, 1) : request.files;
  const file = files[index];

  function end() {
    store.requestPhoto(null);
    if (lastAdded.current)
      store.select({ kind: 'person', personId: lastAdded.current });
  }

  function next() {
    if (index + 1 < files.length) setIndex(index + 1);
    else end();
  }

  const count =
    files.length > 1 ? ` (photo ${index + 1} of ${files.length})` : '';
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !isSaving) end();
      }}
      finalFocus={() => {
        // The panel opens with the last new person.
        if (lastAdded.current) focusPanel();
        else returnFocus(lastFocus);
        return false;
      }}
      title={person ? `Photo of ${person.name}` : `New person${count}`}
    >
      {file && (
        <PhotoStep
          key={index}
          file={file}
          personId={request.personId}
          ignoredCount={request.files.length - files.length}
          hasNext={index + 1 < files.length}
          onSavingChange={setIsSaving}
          onAdded={personId => {
            lastAdded.current = personId;
          }}
          onNext={next}
          onCancel={end}
        />
      )}
    </Dialog>
  );
}
