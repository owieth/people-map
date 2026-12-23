'use client';

import { useState } from 'react';
import { updatePageSettings } from '@/model';
import { type Drawing, OutputDialog } from '@/output';
import { Button } from '@/ui';
import { useEditorState, useEditorStore } from './editor-context';
import { readLayoutNotice } from './layout-notice';
import { layoutDocument, useLayout } from './map-layout';
import { ALLOW_UNDO } from './shortcuts';

export function OutputControl() {
  const store = useEditorStore();
  const page = useEditorState(state => state.document.page);

  /** Reads the store, so it never lags behind the last change. */
  function createDrawing(): Drawing {
    const { document, photoUrls } = store.getState();
    return {
      title: document.title,
      layout: layoutDocument(document),
      photos: photoUrls,
    };
  }

  return (
    <OutputDialog
      page={page}
      onPageChange={changes =>
        store.edit(map => updatePageSettings(map, changes))
      }
      notice={<PageNotice />}
      createDrawing={createDrawing}
      attributes={ALLOW_UNDO}
    />
  );
}

/** Offers what helps here, because the dialog covers the notice on the map. */
function PageNotice() {
  const store = useEditorStore();
  const notice = readLayoutNotice(useLayout());
  const [hasHelped, setHasHelped] = useState(false);
  if (!notice) return hasHelped && 'Everything fits on the page now.';
  return (
    <div className="flex flex-col items-start gap-2">
      <p>{notice.text}</p>
      {notice.actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {notice.actions.map(({ label, page }) => (
            <Button
              key={label}
              size="small"
              onClick={event => {
                // The button goes away, so the focus moves to what replaces it.
                event.currentTarget
                  .closest<HTMLElement>('[role="status"]')
                  ?.focus();
                store.edit(map => updatePageSettings(map, page));
                setHasHelped(true);
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
