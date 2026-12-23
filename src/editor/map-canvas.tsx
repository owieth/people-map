'use client';

import { compareByOrder } from '@/model';
import { AddPeopleOverlay } from './add-people/add-people-overlay';
import { useEditorState } from './editor-context';

/** A plain list until the map view and the layout can be connected. */
export function MapCanvas() {
  const document = useEditorState(state => state.document);
  return (
    <div className="mx-auto max-w-xl px-6 py-12">
      <h1 className="font-serif text-4xl font-semibold text-balance wrap-anywhere">
        {document.title}
      </h1>
      <ul className="mt-6 flex flex-col gap-1 text-lg wrap-anywhere">
        {[...document.people].sort(compareByOrder).map(person => (
          <li key={person.id}>{person.name}</li>
        ))}
      </ul>
      <AddPeopleOverlay />
    </div>
  );
}
