import type { CardLayout, LayoutResult, Point, Rect } from '@/layout';
import type { PersonId } from '@/model';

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

/** In pixels: narrower than this, nobody can tell whose card it is. */
const MIN_SELECTED_WIDTH = 56;
/** Then the map comes this close, so the name can be read. */
const SELECTED_WIDTH = 88;
/** For the controls that lie on top of the map. */
const TOP_ROOM = 96;
const BOTTOM_ROOM = 12;

export const isTooSmall = (card: Rect, { scale }: Viewport) =>
  card.width * scale < MIN_SELECTED_WIDTH;

/**
 * The whole map, or just the selected card where the map gets too small: above
 * `bottomInset` pixels of controls if there is room.
 */
export function fitSelected(
  area: Rect,
  size: Size,
  card: Rect,
  bottomInset = 0
): Viewport {
  const fitted = fitViewport(area, size);
  if (!isTooSmall(card, fitted)) return fitted;
  const clearBottom = Math.max(bottomInset, BOTTOM_ROOM);
  const clearHeight = size.height - TOP_ROOM - clearBottom;
  const isClear = clearHeight / card.height >= MIN_SELECTED_WIDTH / card.width;
  const bottom = isClear ? clearBottom : BOTTOM_ROOM;
  const scale = Math.min(
    SELECTED_WIDTH / card.width,
    (isClear ? clearHeight : Math.max(size.height - 2 * BOTTOM_ROOM, 1)) /
      card.height
  );
  const height = card.height * scale;
  const top = Math.min(
    Math.max((size.height - height) / 2, TOP_ROOM),
    size.height - height - bottom
  );
  return {
    x: card.x + card.width / 2 - size.width / scale / 2,
    y: card.y - top / scale,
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

/**
 * The smallest move that brings `rect` fully on screen, between `topInset` and
 * `bottomInset` pixels of controls; none if it already is.
 */
export function revealRect(
  viewport: Viewport,
  rect: Rect,
  size: Size,
  bottomInset = 0,
  topInset = 0
): Viewport {
  const { scale } = viewport;
  const margin = REVEAL_MARGIN / scale;
  const revealAxis = (
    start: number,
    from: number,
    length: number,
    visible: number,
    before: number,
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
    margin,
    margin
  );
  const y = revealAxis(
    viewport.y,
    rect.y,
    rect.height,
    size.height / scale,
    (REVEAL_MARGIN + topInset) / scale,
    (REVEAL_MARGIN + bottomInset) / scale
  );
  return x === viewport.x && y === viewport.y ? viewport : { x, y, scale };
}

/** In pixels: on a narrower view the buttons at the top take the whole row. */
const NARROW_WIDTH = 480;

/** Also keeps the selected card below the buttons at the top, as far as it fits. */
export function revealSelected(
  viewport: Viewport,
  card: Rect,
  size: Size,
  bottomInset: number
): Viewport {
  const isNarrow = size.width < NARROW_WIDTH;
  const free = size.height - card.height * viewport.scale - BOTTOM_ROOM;
  const topInset = isNarrow ? Math.min(TOP_ROOM, free) - REVEAL_MARGIN : 0;
  return revealRect(viewport, card, size, bottomInset, Math.max(topInset, 0));
}

function middleOf({ x, y, width, height }: Rect): Point {
  return { x: x + width / 2, y: y + height / 2 };
}

export function isOnScreen(viewport: Viewport, rect: Rect, size: Size) {
  const { x, y } = toScreen(viewport, rect);
  return (
    x >= 0 &&
    y >= 0 &&
    x + rect.width * viewport.scale <= size.width &&
    y + rect.height * viewport.scale <= size.height
  );
}

/**
 * Keeps what the user is looking at in place when a new layout moves the cards:
 * the preferred card if it is on screen, otherwise the one closest to the middle.
 */
export function followLayout(
  viewport: Viewport,
  size: Size,
  before: LayoutResult,
  after: LayoutResult,
  preferredId: PersonId | null
): Viewport {
  const movedTo = new Map(after.cards.map(card => [card.personId, card.rect]));
  const center = toLayout(viewport, {
    x: size.width / 2,
    y: size.height / 2,
  });
  const distance = ({ rect }: CardLayout) => {
    const { x, y } = middleOf(rect);
    return Math.hypot(x - center.x, y - center.y);
  };
  let anchor: CardLayout | undefined;
  for (const card of before.cards) {
    if (!movedTo.has(card.personId)) continue;
    if (
      card.personId === preferredId &&
      isOnScreen(viewport, card.rect, size)
    ) {
      anchor = card;
      break;
    }
    if (!anchor || distance(card) < distance(anchor)) anchor = card;
  }
  const target = anchor && movedTo.get(anchor.personId);
  if (!anchor || !target) return viewport;
  const from = middleOf(anchor.rect);
  const to = middleOf(target);
  return {
    ...viewport,
    x: viewport.x + to.x - from.x,
    y: viewport.y + to.y - from.y,
  };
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
