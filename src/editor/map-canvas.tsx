'use client';

import { X } from 'lucide-react';
import { useCallback, useState } from 'react';
import type { LayoutResult } from '@/layout';
import { type MapDrop, MapView } from '@/map-view';
import { type PersonId, updatePageSettings } from '@/model';
import { Button, cn } from '@/ui';
import { AddPeopleOverlay } from './add-people/add-people-overlay';
import { useEditorState, useEditorStore } from './editor-context';
import { focusMap } from './focus-when-shown';
import { readLayoutNotice } from './layout-notice';
import { useLayout } from './map-layout';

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

function LayoutNotice({ layout }: { readonly layout: LayoutResult }) {
  const store = useEditorStore();
  const [dismissedText, setDismissedText] = useState<string>();
  const { text, actions } = readLayoutNotice(layout) ?? {};
  const action = actions?.[0];
  const hasSelection = useEditorState(state => state.selection !== null);
  const isShown = text !== undefined && text !== dismissedText;
  return (
    <div
      role="status"
      // Next to open details, a small screen has room for the card or for this.
      className={cn('mr-auto min-w-0', hasSelection && 'compact:hidden')}
    >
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
            className="size-9 pointer-coarse:size-11"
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
