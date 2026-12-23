import { describe, expect, it } from 'vitest';
import { EXAMPLE_LAYOUT } from '@/layout/example-layout';
import {
  clampViewport,
  findCardAt,
  fitSelected,
  fitViewport,
  followLayout,
  getMapArea,
  panBy,
  revealRect,
  toLayout,
  toScreen,
  zoomAt,
} from './viewport';

const area = { x: 0, y: 0, width: 800, height: 600 };
const size = { width: 1000, height: 700 };

describe('getMapArea', () => {
  it('is the page when everything fits', () => {
    const { width, height } = EXAMPLE_LAYOUT.page;
    expect(getMapArea(EXAMPLE_LAYOUT)).toEqual({ x: 0, y: 0, width, height });
  });

  it('grows on every side for a map that is larger than the page', () => {
    const bounds = { x: -50, y: -20, width: 2000, height: 1000 };
    expect(getMapArea({ ...EXAMPLE_LAYOUT, bounds })).toEqual(bounds);
  });
});

describe('the viewport', () => {
  const fitted = fitViewport(area, size);

  it('fits the whole map in the middle', () => {
    const topLeft = toScreen(fitted, area);
    const bottomRight = toScreen(fitted, { x: 800, y: 600 });
    expect(topLeft.y).toBeCloseTo(24);
    expect(bottomRight.y).toBeCloseTo(700 - 24);
    expect(topLeft.x).toBeCloseTo(1000 - bottomRight.x);
  });

  describe('with a selected card', () => {
    const card = { x: 700, y: 500, width: 80, height: 90 };

    it('shows the whole map while the card is large enough', () => {
      expect(fitSelected(area, size, card)).toEqual(fitted);
    });

    it.each([
      { width: 400, height: 250 },
      { width: 360, height: 190 },
      { width: 300, height: 60 },
    ])('comes closer in a view of $width × $height', small => {
      const viewport = fitSelected(area, small, card);
      const { x, y } = toScreen(viewport, card);
      const height = card.height * viewport.scale;
      expect(x + (card.width * viewport.scale) / 2).toBeCloseTo(
        small.width / 2
      );
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y + height).toBeLessThanOrEqual(small.height);
      expect(viewport.scale).toBeGreaterThan(fitViewport(area, small).scale);
    });
  });

  it('puts the selected card between the controls while there is room', () => {
    const card = { x: 700, y: 500, width: 80, height: 90 };
    for (const height of [250, 300, 400]) {
      const small = { width: 360, height };
      const viewport = fitSelected(area, small, card, 76);
      const { y } = toScreen(viewport, card);
      expect(y).toBeGreaterThanOrEqual(96 - 0.01);
      expect(y + card.height * viewport.scale).toBeLessThanOrEqual(
        height - 76 + 0.01
      );
      expect(card.width * viewport.scale).toBeGreaterThanOrEqual(56);
    }
  });

  it('keeps the point under the pointer when zooming', () => {
    const anchor = { x: 300, y: 200 };
    const zoomed = zoomAt(fitted, anchor, 2, area, size);
    expect(zoomed.scale).toBeCloseTo(fitted.scale * 2);
    const before = toLayout(fitted, anchor);
    const after = toLayout(zoomed, anchor);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it('limits the zoom', () => {
    const anchor = { x: 0, y: 0 };
    expect(zoomAt(fitted, anchor, 1000, area, size).scale).toBe(8);
    expect(zoomAt(fitted, anchor, 0.001, area, size).scale).toBeCloseTo(
      fitted.scale / 2
    );
  });

  it('never loses the map', () => {
    for (const distance of [-1e6, 1e6]) {
      const moved = clampViewport(
        panBy(fitted, distance, distance),
        area,
        size
      );
      const start = toScreen(moved, area);
      const end = toScreen(moved, { x: 800, y: 600 });
      expect(start.x).toBeLessThanOrEqual(1000 - 63.9);
      expect(start.y).toBeLessThanOrEqual(700 - 63.9);
      expect(end.x).toBeGreaterThanOrEqual(63.9);
      expect(end.y).toBeGreaterThanOrEqual(63.9);
    }
  });

  it('moves only as far as needed to show a card', () => {
    const viewport = { x: 0, y: 0, scale: 2 };
    const visible = { x: 100, y: 100, width: 50, height: 50 };
    expect(revealRect(viewport, visible, size)).toBe(viewport);
    const outside = { x: 600, y: 100, width: 50, height: 50 };
    expect(revealRect(viewport, outside, size)).toEqual({
      x: 158,
      y: 0,
      scale: 2,
    });
    const below = { x: 100, y: 400, width: 50, height: 50 };
    expect(revealRect(viewport, below, size, 56).y).toBe(136);
  });
});

describe('followLayout', () => {
  const viewport = { x: 200, y: 200, scale: 2 };
  const move = (distances: Readonly<Record<string, number>>) => ({
    ...EXAMPLE_LAYOUT,
    cards: EXAMPLE_LAYOUT.cards.map(card => ({
      ...card,
      rect: {
        ...card.rect,
        x: card.rect.x + (distances[card.personId] ?? 0),
      },
    })),
  });

  it('keeps the card in the middle of the view in place', () => {
    const after = move({ partner: 40, friend: 90 });
    expect(followLayout(viewport, size, EXAMPLE_LAYOUT, after, null)).toEqual({
      ...viewport,
      x: 240,
    });
  });

  it('prefers the selected card while it is on screen', () => {
    const after = move({ partner: 40, center: 10, friend: 90 });
    const follow = (preferred: string) =>
      followLayout(viewport, size, EXAMPLE_LAYOUT, after, preferred).x;
    expect(follow('center')).toBe(210);
    expect(follow('friend')).toBe(240);
  });

  it('follows another card when the one in the middle is gone', () => {
    const after = move({ center: 10 });
    const cards = after.cards.filter(card => card.personId !== 'partner');
    expect(
      followLayout(viewport, size, EXAMPLE_LAYOUT, { ...after, cards }, null).x
    ).toBe(210);
  });
});

it('finds the card at a point', () => {
  expect(findCardAt(EXAMPLE_LAYOUT, { x: 300, y: 300 })?.personId).toBe(
    'center'
  );
  expect(findCardAt(EXAMPLE_LAYOUT, { x: 10, y: 10 })).toBeUndefined();
});
