'use client';

import { compareByOrder } from '@/model';
import { AddPeopleOverlay } from './add-people/add-people-overlay';
import { useEditorState, useEditorStore } from './editor-context';

/** A plain list until the map view and the layout can be connected. */
export function MapCanvas() {
  const { select } = useEditorStore();
  const document = useEditorState(state => state.document);
  return (
    <div className="mx-auto max-w-xl px-6 py-12">
      <h1 className="font-serif text-4xl font-semibold text-balance wrap-anywhere">
        {document.title}
      </h1>
      <ul className="mt-6 flex flex-col gap-1 text-lg wrap-anywhere">
        {[...document.people].sort(compareByOrder).map(person => (
          <li key={person.id}>
            <button
              type="button"
              data-person-id={person.id}
              onClick={() => select({ kind: 'person', personId: person.id })}
              className="rounded-sm text-left underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-accent"
            >
              {person.name}
            </button>
          </li>
        ))}
      </ul>
      <AddPeopleOverlay />
    </div>
  );
}
