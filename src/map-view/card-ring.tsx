import type { Rect } from '@/layout';
import { SCREEN_ACCENT, SCREEN_INK } from './theme';

/** Offsets and widths are in screen pixels, whatever the zoom. */
const RINGS = {
  selected: { offset: 3, width: 2, color: SCREEN_ACCENT, dash: undefined },
  focused: { offset: 6, width: 2, color: SCREEN_INK, dash: undefined },
  drop: { offset: 3, width: 2.5, color: SCREEN_ACCENT, dash: '6 4' },
} as const;

export function CardRing({
  kind,
  rect,
  scale,
}: {
  kind: keyof typeof RINGS;
  rect: Rect | undefined;
  scale: number;
}) {
  if (!rect) return null;
  const { width, color, dash, ...ring } = RINGS[kind];
  const offset = ring.offset / scale;
  return (
    <rect
      data-ring={kind}
      x={rect.x - offset}
      y={rect.y - offset}
      width={rect.width + 2 * offset}
      height={rect.height + 2 * offset}
      rx={5 + offset}
      fill="none"
      pointerEvents="none"
      stroke={color}
      strokeWidth={width}
      strokeDasharray={dash}
      vectorEffect="non-scaling-stroke"
    />
  );
}
