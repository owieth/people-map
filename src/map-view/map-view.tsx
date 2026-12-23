'use client';

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import type { LayoutResult, Point } from '@/layout';
import type { PersonId } from '@/model';
import { cn } from '@/ui';
import { CardRing } from './card-ring';
import { MapSvg, type GetCardProps, type PhotoUrls } from './map-svg';
import { MapViewportContext } from './map-viewport-context';
import { useViewport } from './use-viewport';
import { findCardAt, getMapArea, toLayout, toScreen } from './viewport';
import { ZoomControls } from './zoom-controls';

const ZOOM_STEP = 1.25;
const PAN_STEP = 60;

export interface MapDrop {
  readonly files: readonly File[];
  /** The card under the pointer, or null for empty space. */
  readonly personId: PersonId | null;
  /** Where on the map, in points. */
  readonly point: Point;
}

export interface MapViewProps {
  layout: LayoutResult;
  /** The accessible name of the map. */
  title: string;
  photos?: PhotoUrls;
  selectedPersonId?: PersonId | null;
  /** Called with null when empty space is chosen. */
  onSelectPerson: (personId: PersonId | null) => void;
  /** Without it, the map takes no files. */
  onDropFiles?: (drop: MapDrop) => void;
  /**
   * Controls on top of the map, placed with `MapAnchor`. They are HTML outside
   * the SVG, so they never reach print or export.
   */
  overlay?: ReactNode;
  className?: string;
}

/** The map on screen, with zoom, pan, selection and file drops. Fills its parent. */
export function MapView({
  layout,
  title,
  photos,
  selectedPersonId = null,
  onSelectPerson,
  onDropFiles,
  overlay,
  className,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const area = getMapArea(layout);
  const { size, viewport, zoom, pan, fit, reveal, pointIn, ...pointer } =
    useViewport(containerRef, area);
  const [focusedPersonId, setFocusedPersonId] = useState<PersonId | null>(null);
  const [dropTarget, setDropTarget] = useState<PersonId | 'empty' | null>(null);

  const getCardProps = useCallback<GetCardProps>(
    ({ personId }) => ({
      role: 'button',
      tabIndex: 0,
      'aria-pressed': personId === selectedPersonId,
      style: { cursor: 'pointer', outline: 'none' },
    }),
    [selectedPersonId]
  );

  const overlayContext = useMemo(
    () =>
      viewport && {
        scale: viewport.scale,
        toScreen: (point: Point) => toScreen(viewport, point),
      },
    [viewport]
  );

  const handleClick = (event: MouseEvent) => {
    // A click without a pointer, as from a screen reader, has no detail.
    if (event.detail > 0 && pointer.wasDragged()) return;
    onSelectPerson(personIdOf(event.target));
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const select = () => onSelectPerson(personIdOf(event.target));
    const actions: Partial<Record<string, () => void>> = {
      Enter: select,
      ' ': select,
      '+': () => zoom(ZOOM_STEP),
      '=': () => zoom(ZOOM_STEP),
      '-': () => zoom(1 / ZOOM_STEP),
      '0': fit,
      ArrowLeft: () => pan(PAN_STEP, 0),
      ArrowRight: () => pan(-PAN_STEP, 0),
      ArrowUp: () => pan(0, PAN_STEP),
      ArrowDown: () => pan(0, -PAN_STEP),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  const handleFocus = (event: FocusEvent) => {
    if (!event.target.matches(':focus-visible')) return;
    const personId = personIdOf(event.target);
    const card = layout.cards.find(card => card.personId === personId);
    if (!card) return;
    setFocusedPersonId(card.personId);
    reveal(card.rect);
  };

  const findDrop = (event: DragEvent) => {
    if (!viewport) return null;
    const point = toLayout(viewport, pointIn(event));
    return { point, personId: findCardAt(layout, point)?.personId ?? null };
  };

  const handleDragOver = (event: DragEvent) => {
    if (!onDropFiles || !event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setDropTarget(findDrop(event)?.personId ?? 'empty');
  };

  const handleDragLeave = (event: DragEvent) => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    setDropTarget(null);
  };

  const handleDrop = (event: DragEvent) => {
    setDropTarget(null);
    if (!onDropFiles || !event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    const drop = findDrop(event);
    const files = [...event.dataTransfer.files];
    if (drop && files.length > 0) onDropFiles({ ...drop, files });
  };

  const visibleArea =
    size && viewport
      ? {
          x: viewport.x,
          y: viewport.y,
          width: size.width / viewport.scale,
          height: size.height / viewport.scale,
        }
      : area;
  const scale = viewport?.scale ?? 1;
  const ringFor = (personId: PersonId | null) =>
    layout.cards.find(card => card.personId === personId)?.rect;

  return (
    <div
      ref={containerRef}
      className={cn('relative size-full overflow-hidden', className)}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <MapSvg
        layout={layout}
        photos={photos}
        title={title}
        area={visibleArea}
        getCardProps={getCardProps}
        className="absolute inset-0 size-full cursor-grab touch-none select-none active:cursor-grabbing"
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onBlur={() => setFocusedPersonId(null)}
        {...pointer.handlers}
      >
        <CardRing
          kind="selected"
          rect={ringFor(selectedPersonId)}
          scale={scale}
        />
        <CardRing
          kind="focused"
          rect={ringFor(focusedPersonId)}
          scale={scale}
        />
        <CardRing kind="drop" rect={ringFor(dropTarget)} scale={scale} />
      </MapSvg>
      {dropTarget === 'empty' && (
        <div className="pointer-events-none absolute inset-2 rounded-lg border-2 border-dashed border-accent" />
      )}
      {overlayContext && (
        <MapViewportContext value={overlayContext}>
          <div className="pointer-events-none absolute inset-0 print:hidden">
            {overlay}
          </div>
        </MapViewportContext>
      )}
      <ZoomControls
        onZoomIn={() => zoom(ZOOM_STEP)}
        onZoomOut={() => zoom(1 / ZOOM_STEP)}
        onFit={fit}
      />
    </div>
  );
}

function personIdOf(target: EventTarget): PersonId | null {
  if (!(target instanceof Element)) return null;
  const card = target.closest('[data-person-id]');
  return card?.getAttribute('data-person-id') ?? null;
}
