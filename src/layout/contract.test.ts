import { describe, expect, it } from 'vitest';
import { EXAMPLE_LAYOUT } from './example-layout';
import {
  createPage,
  fitsPage,
  getPageSizeMm,
  MIN_NAME_SIZE,
} from './page-size';
import type { Point, Rect } from './types';

const { page, bounds, cards, connectors, clusters } = EXAMPLE_LAYOUT;

function contains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

function segmentRect(from: Point, to: Point): Rect {
  return {
    x: Math.min(from.x, to.x),
    y: Math.min(from.y, to.y),
    width: Math.abs(from.x - to.x),
    height: Math.abs(from.y - to.y),
  };
}

describe('page', () => {
  it('has the exact paper size', () => {
    expect(getPageSizeMm('a3', 'landscape')).toEqual({
      width: 420,
      height: 297,
    });
    const a4 = createPage('a4', 'portrait');
    expect(a4.width).toBeCloseTo(595.276, 3);
    expect(a4.height).toBeCloseTo(841.89, 3);
  });

  it('does not fit only when the layout says so', () => {
    expect(fitsPage(EXAMPLE_LAYOUT)).toBe(true);
    expect(
      fitsPage({
        ...EXAMPLE_LAYOUT,
        warnings: [{ code: 'does-not-fit', suggestions: ['use-a3'] }],
      })
    ).toBe(false);
  });
});

describe('the example layout', () => {
  it('stays inside its bounds and the page margins', () => {
    const printable = {
      x: page.margin,
      y: page.margin,
      width: page.width - 2 * page.margin,
      height: page.height - 2 * page.margin,
    };
    expect(contains(printable, bounds)).toBe(true);
    for (const { rect } of [...cards, ...clusters])
      expect(contains(bounds, rect)).toBe(true);
    expect(EXAMPLE_LAYOUT.smallestNameSize).toBeGreaterThanOrEqual(
      MIN_NAME_SIZE
    );
  });

  it('has no overlapping cards and no line across a card', () => {
    cards.forEach((card, index) => {
      for (const other of cards.slice(index + 1)) {
        expect(overlaps(card.rect, other.rect)).toBe(false);
      }
      for (const { from, to } of connectors.flatMap(
        connector => connector.segments
      )) {
        expect(overlaps(card.rect, segmentRect(from, to))).toBe(false);
      }
    });
  });

  it('keeps cluster members inside their cluster and everyone else outside', () => {
    for (const cluster of clusters) {
      for (const card of cards) {
        const isMember = cluster.personIds.includes(card.personId);
        expect(contains(cluster.rect, card.rect)).toBe(isMember);
        expect(overlaps(cluster.rect, card.rect)).toBe(isMember);
      }
    }
  });
});
