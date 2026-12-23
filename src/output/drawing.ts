import { fitsPage, type LayoutResult, type Rect } from '@/layout';
import type { PhotoUrls } from '@/map-view';

/** The map as it is now, ready to leave the screen. */
export interface Drawing {
  readonly title: string;
  readonly layout: LayoutResult;
  readonly photos: PhotoUrls;
}

/**
 * The part of the layout that fills the paper: the page itself, or for a map that
 * is too large, a larger area of the same shape around it. Shrinking that to the
 * paper keeps the margins free.
 */
export function getPaperArea(layout: LayoutResult): Rect {
  const { page, bounds } = layout;
  const factor = fitsPage(layout)
    ? 1
    : Math.max(
        bounds.width / (page.width - 2 * page.margin),
        bounds.height / (page.height - 2 * page.margin)
      );
  if (factor <= 1)
    return { x: 0, y: 0, width: page.width, height: page.height };
  const width = page.width * factor;
  const height = page.height * factor;
  return {
    x: bounds.x + bounds.width / 2 - width / 2,
    y: bounds.y + bounds.height / 2 - height / 2,
    width,
    height,
  };
}
