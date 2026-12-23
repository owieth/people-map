import { expect, it } from 'vitest';
import { connectorPath, mourningBandPath } from './shapes';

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
