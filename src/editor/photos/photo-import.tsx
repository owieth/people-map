'use client';

/**
 * The slot for the crop dialog (#14), always mounted while a map is open. It
 * shows while the editor state has a `photoRequest`. Anything that takes a file
 * calls `requestPhoto`: a drop on the map in `map-canvas.tsx`, a picker in the
 * details panel, or a paste listener here.
 */
export function PhotoImport() {
  return null;
}
