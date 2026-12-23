'use client';

import { useEffect, useEffectEvent, useState } from 'react';
// The browser prints as soon as its event handlers return.
// react-doctor-disable-next-line react-doctor/no-flush-sync
import { createPortal, flushSync } from 'react-dom';
import { getPageSizeMm } from '@/layout';
import { MapSvg } from '@/map-view';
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
    const { photos } = draw();
    await Promise.allSettled([...photos.values()].map(decodeImage));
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
  const { width, height } = getPageSizeMm(
    layout.page.paper,
    layout.page.orientation
  );
  return createPortal(
    <div data-print-sheet="" className="hidden print:block">
      <style>{printStyles(width, height)}</style>
      <MapSvg
        layout={layout}
        photos={photos}
        title={title}
        area={getPaperArea(layout)}
        theme="print"
        className="block"
        width={`${width}mm`}
        height={`${height}mm`}
      />
    </div>,
    // A sheet exists only after an event in the browser.
    // react-doctor-disable-next-line react-doctor/no-unguarded-browser-global-in-render-or-hook-init
    document.body
  );
}

/** Dialogs set styles on the page itself, so these have to win. */
function printStyles(width: number, height: number): string {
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
  [data-print-sheet] { height: ${height}mm; overflow: hidden; break-inside: avoid; }
}`;
}
