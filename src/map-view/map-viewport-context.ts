import { createContext, useContext } from 'react';
import type { Point } from '@/layout';

export interface MapViewportContextValue {
  /** Screen pixels per point. */
  readonly scale: number;
  /** From the layout to pixels inside the map view. */
  readonly toScreen: (point: Point) => Point;
  /** Moves the map as far as needed to show an element of the overlay. */
  readonly reveal: (element: Element) => void;
}

export const MapViewportContext = createContext<MapViewportContextValue | null>(
  null
);

/** For anything in the overlay of a `MapView`. */
export function useMapViewport(): MapViewportContextValue {
  const value = useContext(MapViewportContext);
  if (!value) throw new Error('This component belongs inside a MapView.');
  return value;
}
