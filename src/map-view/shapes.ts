import type { Portrait, Segment } from '@/layout';

const round = (value: number) => Math.round(value * 1000) / 1000;

/** Touching segments become one line, so dashes and corners run on. */
export function connectorPath(segments: readonly Segment[]): string {
  return segments
    .map(({ from, to }, index) => {
      const previous = segments[index - 1]?.to;
      const continues = previous?.x === from.x && previous.y === from.y;
      const start = continues ? '' : `M${round(from.x)} ${round(from.y)}`;
      return `${start}L${round(to.x)} ${round(to.y)}`;
    })
    .join('');
}

/** Of the radius, from the middle. */
export const BAND_INNER = 0.64;
const BAND_OUTER = 0.8;

/** A band across the lower right of a circle, its ends following the edge. */
export function mourningBandPath(
  { cx, cy }: Pick<Portrait, 'cx' | 'cy'>,
  radius: number
): string {
  const pointAt = (distance: number, side: 1 | -1) => {
    const angle = Math.PI / 4 + side * Math.acos(distance);
    return `${round(cx + radius * Math.cos(angle))} ${round(cy + radius * Math.sin(angle))}`;
  };
  const arc = `A${round(radius)} ${round(radius)} 0 0`;
  return [
    `M${pointAt(BAND_INNER, -1)}`,
    `${arc} 1 ${pointAt(BAND_OUTER, -1)}`,
    `L${pointAt(BAND_OUTER, 1)}`,
    `${arc} 1 ${pointAt(BAND_INNER, 1)}`,
    'Z',
  ].join('');
}
