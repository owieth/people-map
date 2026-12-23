import type { ReactNode } from 'react';
import type { Point } from '@/layout';
import { cn } from '@/ui';
import { useMapViewport } from './map-viewport-context';

/** Centres its children on a point of the map. They keep their size when zooming. */
export function MapAnchor({
  at,
  className,
  children,
}: {
  at: Point;
  className?: string;
  children: ReactNode;
}) {
  const { x, y } = useMapViewport().toScreen(at);
  return (
    <div
      className={cn('pointer-events-auto absolute top-0 left-0', className)}
      style={{
        transform: `translate(${x}px, ${y}px) translate(-50%, -50%)`,
      }}
    >
      {children}
    </div>
  );
}
