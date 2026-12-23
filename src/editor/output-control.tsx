'use client';

import { fitsPage } from '@/layout';
import { updatePageSettings } from '@/model';
import { type Drawing, OutputDialog } from '@/output';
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

function PageNotice() {
  const layout = useLayout();
  const text = readLayoutNotice(layout)?.text;
  if (fitsPage(layout)) return text;
  return `${text} It is made smaller to fit, so names may be hard to read.`;
}
