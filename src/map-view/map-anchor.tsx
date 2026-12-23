import { type ReactNode, useEffect, useEffectEvent, useRef } from 'react';
import type { Point } from '@/layout';
import { cn } from '@/ui';
import { useMapViewport } from './map-viewport-context';

/** Which side of the point the children are on. */
const ALIGNMENTS = {
  center: 'translate(-50%, -50%)',
  above: 'translate(-50%, -100%)',
  below: 'translate(-50%, 0)',
  before: 'translate(-100%, -50%)',
  after: 'translate(0, -50%)',
} as const;

export type MapAnchorAlignment = keyof typeof ALIGNMENTS;

/**
 * Places its children at a point of the map. They keep their size when zooming.
 * While one of them has the focus, it stays on screen when the point moves.
 */
export function MapAnchor({
  at,
  align = 'center',
  className,
  children,
}: {
  at: Point;
  align?: MapAnchorAlignment;
  className?: string;
  children: ReactNode;
}) {
  const { toScreen, reveal } = useMapViewport();
  const elementRef = useRef<HTMLDivElement>(null);
  const { x, y } = toScreen(at);

  const followFocus = useEffectEvent(() => {
    const element = elementRef.current;
    if (element?.contains(document.activeElement)) reveal(element);
  });
  useEffect(() => followFocus(), [at.x, at.y]);

  return (
    <div
      ref={elementRef}
      className={cn('pointer-events-auto absolute top-0 left-0', className)}
      style={{
        transform: `translate(${x}px, ${y}px) ${ALIGNMENTS[align]}`,
      }}
    >
      {children}
    </div>
  );
}
