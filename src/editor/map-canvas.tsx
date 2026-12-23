'use client';

import { useCallback, useDeferredValue, useMemo } from 'react';
import { type LayoutResult, layoutMap, textMeasurer } from '@/layout';
import { type MapDrop, MapView } from '@/map-view';
import type { PersonId } from '@/model';
import { deriveRelationshipLabels } from '@/relationships';
import { Button } from '@/ui';
import { AddPeopleOverlay } from './add-people/add-people-overlay';
import { useEditorState, useEditorStore } from './editor-context';
import { focusMap } from './focus-when-shown';
import { readLayoutNotice } from './layout-notice';

export function MapCanvas() {
  const store = useEditorStore();
  const title = useEditorState(state => state.document.title);
  const photoUrls = useEditorState(state => state.photoUrls);
  const selection = useEditorState(state => state.selection);
  const layout = useLayout();

  const selectPerson = useCallback(
    (personId: PersonId | null) =>
      store.select(personId === null ? null : { kind: 'person', personId }),
    [store]
  );
  const requestPhoto = useCallback(
    ({ files, personId }: MapDrop) => store.requestPhoto({ files, personId }),
    [store]
  );

  return (
    <>
      <h1 className="sr-only">{title}</h1>
      <MapView
        layout={layout}
        title={title}
        photos={photoUrls}
        selectedPersonId={
          selection?.kind === 'person' ? selection.personId : null
        }
        onSelectPerson={selectPerson}
        onDropFiles={requestPhoto}
        overlay={<AddPeopleOverlay />}
      />
      <LayoutNotice layout={layout} />
    </>
  );
}

/** Follows the document a moment later, so a large map never holds up typing. */
function useLayout(): LayoutResult {
  const document = useDeferredValue(useEditorState(state => state.document));
  return useMemo(
    () =>
      layoutMap({
        document,
        labels: deriveRelationshipLabels(document),
        measurer: textMeasurer,
      }),
    [document]
  );
}

/** Lies on top of the map, so the map keeps its place when it comes and goes. */
function LayoutNotice({ layout }: { readonly layout: LayoutResult }) {
  const store = useEditorStore();
  const { text, action } = readLayoutNotice(layout) ?? {};
  return (
    <div
      role="status"
      className="pointer-events-none absolute inset-x-4 bottom-18 flex sm:right-44 sm:bottom-4"
    >
      {text && (
        <div className="pointer-events-auto flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-line bg-card px-4 py-2 text-sm">
          <p className="text-pretty">{text}</p>
          {action && (
            <Button
              size="small"
              onClick={() => {
                store.edit(action.change);
                focusMap();
              }}
            >
              {action.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
