'use client';

import { useEffect, useEffectEvent, useState } from 'react';
// The browser prints as soon as its event handlers return.
// react-doctor-disable-next-line react-doctor/no-flush-sync
import { createPortal, flushSync } from 'react-dom';
import { getPageSizeMm } from '@/layout';
import { MapSvg } from '@/map-view';
import type { Orientation, Paper } from '@/model';
import { type Drawing, getPaperArea } from './drawing';

/**
 * Puts the map on paper instead of the interface, whether the user prints with
 * `print` or from the browser's menu. The browser announces both, so the sheet is
 * drawn at that moment, from the latest edits. Render the sheet anywhere.
 */
export function usePrintSheet(createDrawing: () => Drawing) {
  // Stays afterwards, because Safari may still be drawing the page when it
  // reports that printing is over.
  const [drawing, setDrawing] = useState<Drawing>();

  function draw(): Drawing {
    const next = createDrawing();
    flushSync(() => setDrawing(next));
    return next;
  }

  const handlePrint = useEffectEvent(() => void draw());
  useEffect(() => {
    const listener = () => handlePrint();
    window.addEventListener('beforeprint', listener);
    return () => window.removeEventListener('beforeprint', listener);
  }, []);

  /** Safari prints what it has, so the photos have to be there first. */
  async function print(): Promise<void> {
    const { layout, photos } = draw();
    const urls = layout.cards.flatMap(
      ({ portrait }) => photos.get(portrait.photoId ?? '') ?? []
    );
    await Promise.allSettled(urls.map(decodeImage));
    window.print();
  }

  return { sheet: drawing && <PrintSheet drawing={drawing} />, print };
}

function decodeImage(url: string): Promise<void> {
  const image = new Image();
  image.src = url;
  return image.decode();
}

function PrintSheet({ drawing }: { readonly drawing: Drawing }) {
  const { layout, photos, title } = drawing;
  const { paper, orientation } = layout.page;
  return createPortal(
    <div data-print-sheet="" className="hidden print:block">
      <style>{printStyles(paper, orientation)}</style>
      <MapSvg
        layout={layout}
        photos={photos}
        title={title}
        area={getPaperArea(layout)}
        theme="print"
        className="block h-auto w-full"
      />
    </div>,
    // A sheet exists only after an event in the browser.
    // react-doctor-disable-next-line react-doctor/no-unguarded-browser-global-in-render-or-hook-init
    document.body
  );
}

/** Less than the empty margin of the map, in millimetres. */
const CUT_MM = 9;

/**
 * Dialogs set styles on the page itself, so these have to win.
 *
 * The map fills the width of the page and is not sized in millimetres, because
 * Safari enlarges those when printing, and a browser that ignores `@page` may
 * use other paper. The sheet ends a little above the bottom of the page: with
 * margins added by the browser, a full page would continue on a second one.
 * Heights relative to the page do not work in Safari.
 */
function printStyles(paper: Paper, orientation: Orientation): string {
  const { width, height } = getPageSizeMm(paper, orientation);
  return `
@page { size: ${width}mm ${height}mm; margin: 0; }
@media print {
  html, body {
    position: static !important;
    width: auto !important;
    height: auto !important;
    min-height: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    overflow: visible !important;
    background: none !important;
  }
  body > :not([data-print-sheet]) { display: none !important; }
  [data-print-sheet] { aspect-ratio: ${width} / ${height - CUT_MM}; overflow: hidden; break-inside: avoid; }
}`;
}
