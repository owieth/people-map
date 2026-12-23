import type { CardLayout, LayoutResult, Point, Rect } from '@/layout';

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Which part of the layout is on screen. */
export interface Viewport {
  /** The layout point in the top left corner. */
  readonly x: number;
  readonly y: number;
  /** Screen pixels per point. */
  readonly scale: number;
}

const FIT_PADDING = 24;
const MAX_SCALE = 8;
/** At least this much of the map always stays on screen, in pixels. */
const MIN_VISIBLE = 64;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/** Everything there is to see: the page, and whatever does not fit on it. */
export function getMapArea({ page, bounds }: LayoutResult): Rect {
  const x = Math.min(0, bounds.x);
  const y = Math.min(0, bounds.y);
  return {
    x,
    y,
    width: Math.max(page.width, bounds.x + bounds.width) - x,
    height: Math.max(page.height, bounds.y + bounds.height) - y,
  };
}

export function fitViewport(area: Rect, size: Size): Viewport {
  const padding = Math.min(FIT_PADDING, size.width * 0.03);
  const scale = Math.max(
    Math.min(
      (size.width - 2 * padding) / area.width,
      (size.height - 2 * padding) / area.height
    ),
    0.01
  );
  return {
    x: area.x + area.width / 2 - size.width / scale / 2,
    y: area.y + area.height / 2 - size.height / scale / 2,
    scale,
  };
}

/** Keeps the zoom in range and part of the map on screen. */
export function clampViewport(
  viewport: Viewport,
  area: Rect,
  size: Size
): Viewport {
  const minScale = fitViewport(area, size).scale / 2;
  const scale = clamp(viewport.scale, minScale, MAX_SCALE);
  const visible = MIN_VISIBLE / scale;
  return {
    x: clamp(
      viewport.x,
      area.x + visible - size.width / scale,
      area.x + area.width - visible
    ),
    y: clamp(
      viewport.y,
      area.y + visible - size.height / scale,
      area.y + area.height - visible
    ),
    scale,
  };
}

export function toScreen(viewport: Viewport, point: Point): Point {
  return {
    x: (point.x - viewport.x) * viewport.scale,
    y: (point.y - viewport.y) * viewport.scale,
  };
}

export function toLayout(viewport: Viewport, point: Point): Point {
  return {
    x: viewport.x + point.x / viewport.scale,
    y: viewport.y + point.y / viewport.scale,
  };
}

/** Moves the map by a distance in pixels. */
export function panBy(viewport: Viewport, dx: number, dy: number): Viewport {
  return {
    ...viewport,
    x: viewport.x - dx / viewport.scale,
    y: viewport.y - dy / viewport.scale,
  };
}

/** Zooms while the layout point under `anchor`, in pixels, stays where it is. */
export function zoomAt(
  viewport: Viewport,
  anchor: Point,
  factor: number,
  area: Rect,
  size: Size
): Viewport {
  const { scale } = clampViewport(
    { ...viewport, scale: viewport.scale * factor },
    area,
    size
  );
  const fixed = toLayout(viewport, anchor);
  return {
    x: fixed.x - anchor.x / scale,
    y: fixed.y - anchor.y / scale,
    scale,
  };
}

const REVEAL_MARGIN = 16;
/** Room for the zoom controls. */
const REVEAL_MARGIN_BOTTOM = 72;

/** The smallest move that brings `rect` fully on screen; none if it already is. */
export function revealRect(
  viewport: Viewport,
  rect: Rect,
  size: Size
): Viewport {
  const { scale } = viewport;
  const before = REVEAL_MARGIN / scale;
  const revealAxis = (
    start: number,
    from: number,
    length: number,
    visible: number,
    after: number
  ) => {
    const first = from - before;
    const last = from + length + after - visible;
    // Something larger than the screen shows its beginning.
    return first < last ? first : clamp(start, last, first);
  };
  const x = revealAxis(
    viewport.x,
    rect.x,
    rect.width,
    size.width / scale,
    before
  );
  const y = revealAxis(
    viewport.y,
    rect.y,
    rect.height,
    size.height / scale,
    REVEAL_MARGIN_BOTTOM / scale
  );
  return x === viewport.x && y === viewport.y ? viewport : { x, y, scale };
}

export function findCardAt(
  layout: LayoutResult,
  { x, y }: Point
): CardLayout | undefined {
  return layout.cards.find(
    ({ rect }) =>
      x >= rect.x &&
      x <= rect.x + rect.width &&
      y >= rect.y &&
      y <= rect.y + rect.height
  );
}
