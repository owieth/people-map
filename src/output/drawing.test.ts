import { describe, expect, it } from 'vitest';
import { layoutMap, type LayoutResult, textMeasurer } from '@/layout';
import { createRandomMap } from '@/layout/testing';
import { FIXTURES } from '@/sample/fixtures';
import { getPaperArea } from './drawing';

const layoutOf = (document: typeof FIXTURES.sample): LayoutResult =>
  layoutMap({ document, labels: new Map(), measurer: textMeasurer });

describe('getPaperArea', () => {
  it('is the page when the map fits', () => {
    const { page, ...layout } = layoutOf(FIXTURES.sample);
    expect(getPaperArea({ page, ...layout })).toEqual({
      x: 0,
      y: 0,
      width: page.width,
      height: page.height,
    });
  });

  it('shrinks a map that is too large into the margins', () => {
    const layout = layoutOf(
      createRandomMap(8, {
        paper: 'a4',
        orientation: 'portrait',
        visibleDetails: [],
      })
    );
    const { page, bounds, warnings } = layout;
    expect(warnings[0]?.code).toBe('does-not-fit');

    const area = getPaperArea(layout);
    expect(area.width / area.height).toBeCloseTo(page.width / page.height);
    const margin = (page.margin * area.width) / page.width - 0.01;
    expect(bounds.x - area.x).toBeGreaterThan(margin);
    expect(bounds.y - area.y).toBeGreaterThan(margin);
    expect(area.x + area.width - bounds.x - bounds.width).toBeGreaterThan(
      margin
    );
    expect(area.y + area.height - bounds.y - bounds.height).toBeGreaterThan(
      margin
    );
  });
});
