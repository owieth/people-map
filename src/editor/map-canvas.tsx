'use client';

import { X } from 'lucide-react';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { type LayoutResult, layoutMap, textMeasurer } from '@/layout';
import { type MapDrop, MapView } from '@/map-view';
import { type MapDocument, type PersonId, updatePageSettings } from '@/model';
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
        overlay={<AddPeopleOverlay layout={layout} />}
        notice={<LayoutNotice layout={layout} />}
      />
    </>
  );
}

/** What the layout reads. The title and the revision move nothing. */
const LAYOUT_FIELDS = [
  'centerPersonId',
  'page',
  'people',
  'parentLinks',
  'partnerLinks',
  'siblingLinks',
  'groups',
  'memberships',
] as const satisfies readonly (keyof MapDocument)[];

/** Deferred, so typed text appears before a large map is laid out again. */
function useLayout(): LayoutResult {
  const latest = useDeferredValue(useEditorState(state => state.document));
  const [document, setDocument] = useState(latest);
  if (LAYOUT_FIELDS.some(field => document[field] !== latest[field]))
    setDocument(latest);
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

function LayoutNotice({ layout }: { readonly layout: LayoutResult }) {
  const store = useEditorStore();
  const [dismissedText, setDismissedText] = useState<string>();
  const { text, action } = readLayoutNotice(layout) ?? {};
  const isShown = text !== undefined && text !== dismissedText;
  return (
    <div role="status" className="mr-auto min-w-0">
      {isShown && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-card py-1 pr-1 pl-4 text-sm">
          <p className="py-1 text-pretty">{text}</p>
          {action && (
            <Button
              size="small"
              onClick={() => {
                store.edit(map => updatePageSettings(map, action.page));
                focusMap();
              }}
            >
              {action.label}
            </Button>
          )}
          <Button
            variant="quiet"
            size="icon"
            className="size-9"
            aria-label="Dismiss"
            onClick={() => {
              setDismissedText(text);
              focusMap();
            }}
          >
            <X aria-hidden className="size-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
