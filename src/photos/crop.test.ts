import { describe, expect, it } from 'vitest';
import { MAX_ZOOM, moveCrop, startCrop, zoomCrop, zoomOf } from './crop';

const wide = { width: 900, height: 600 };
const tall = { width: 600, height: 900 };

describe('startCrop', () => {
  it('takes the largest square', () => {
    expect(startCrop(wide)).toEqual({ x: 150, y: 0, size: 600 });
    expect(startCrop(tall)).toEqual({ x: 0, y: 100, size: 600 });
  });
});

describe('moveCrop', () => {
  it('stops at every edge', () => {
    const crop = { x: 100, y: 100, size: 200 };
    expect(moveCrop(crop, wide, { x: 30, y: -40 })).toEqual({
      x: 130,
      y: 60,
      size: 200,
    });
    expect(moveCrop(crop, wide, { x: 5000, y: 5000 })).toEqual({
      x: 700,
      y: 400,
      size: 200,
    });
    expect(moveCrop(crop, wide, { x: -5000, y: -5000 })).toEqual({
      x: 0,
      y: 0,
      size: 200,
    });
  });
});

describe('zoomCrop', () => {
  it('keeps the middle in place', () => {
    const crop = zoomCrop(startCrop(wide), wide, 2);
    expect(crop).toEqual({ x: 300, y: 150, size: 300 });
    expect(zoomOf(crop, wide)).toBe(2);
  });

  it('stays inside the image when zooming out at a corner', () => {
    const corner = { x: 780, y: 480, size: 120 };
    expect(zoomCrop(corner, wide, 1)).toEqual({ x: 300, y: 0, size: 600 });
  });

  it('has limits', () => {
    const start = startCrop(wide);
    expect(zoomOf(zoomCrop(start, wide, 100), wide)).toBe(MAX_ZOOM);
    expect(zoomCrop(start, wide, 0.1)).toEqual(start);
  });
});
