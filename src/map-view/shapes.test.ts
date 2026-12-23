import { expect, it } from 'vitest';
import { textMeasurer } from '@/layout';
import { createCard } from '@/layout/card';
import { createScale } from '@/layout/scale';
import { BAND_INNER, connectorPath, mourningBandPath } from './shapes';

it('joins touching segments and starts again after a gap', () => {
  const at = (x: number, y: number) => ({ x, y });
  expect(
    connectorPath([
      { from: at(0, 0), to: at(0, 10) },
      { from: at(0, 10), to: at(5, 10) },
      { from: at(8, 10), to: at(9, 10) },
    ])
  ).toBe('M0 0L0 10L5 10M8 10L9 10');
});

it('keeps the mourning band inside the portrait', () => {
  const path = mourningBandPath({ cx: 100, cy: 50 }, 20);
  const corners = [...path.matchAll(/([\d.]+) ([\d.]+)(?=[LAZ]|$)/g)].map(
    ([, x, y]) => Math.hypot(Number(x) - 100, Number(y) - 50)
  );
  expect(corners).toHaveLength(4);
  for (const distance of corners) expect(distance).toBeCloseTo(20, 1);
});

it.each(['Willem Wouters', 'Martha Mumford', 'Quentin Quigley', 'Ida Ilves'])(
  'leaves room between the mourning band and the initials of %s',
  name => {
    const { cx, cy, radius, initials } = createCard(
      {
        person: { id: 'a', name, order: 0, deceased: true },
        isCenter: false,
        otherGroups: [],
        visibleDetails: new Set(),
      },
      { scale: createScale(10), measurer: textMeasurer }
    ).portrait;
    const { text, style, x, baseline } = initials;
    const right = x + textMeasurer.width(text, style) / 2 - cx;
    // The band runs from the lower left to the upper right.
    const reach = (right + baseline - cy) / Math.SQRT2;
    // The photo, and so the band, ends a little inside the edge.
    expect(reach).toBeLessThan((BAND_INNER * 0.9 - 0.1) * radius);
  }
);
