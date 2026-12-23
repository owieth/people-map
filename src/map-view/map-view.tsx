'use client';

import {
  useCallback,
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
/** In milliseconds and pixels. */
const DOUBLE_CLICK = { time: 400, distance: 24 };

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
  /** A short message at the lower edge, next to the zoom buttons. */
  notice?: ReactNode;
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
  notice,
  className,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const findCard = (personId: PersonId | null) =>
    layout.cards.find(card => card.personId === personId);
  const rectOf = (personId: PersonId | null) => findCard(personId)?.rect;

  const controlsRef = useRef<HTMLDivElement>(null);
  const {
    size,
    viewport,
    zoom,
    pan,
    fit,
    showSelected,
    reveal,
    pointIn,
    ...pointer
  } = useViewport(containerRef, controlsRef, layout, selectedPersonId);
  const [focusedPersonId, setFocusedPersonId] = useState<PersonId | null>(null);
  const [dropTarget, setDropTarget] = useState<PersonId | 'empty' | null>(null);

  const leftWindowFrom = useRef<Element | null>(null);

  // Removing the focused card sends no blur event.
  if (focusedPersonId !== null && !findCard(focusedPersonId))
    setFocusedPersonId(null);

  const getCardProps = useCallback<GetCardProps>(
    ({ personId }) => ({
      role: 'button',
      tabIndex: 0,
      'aria-pressed': personId === selectedPersonId,
      style: { cursor: 'pointer', outline: 'none' },
    }),
    [selectedPersonId]
  );

  const revealElement = (element: Element) => {
    if (!viewport) return;
    const box = element.getBoundingClientRect();
    const corner = pointIn({ clientX: box.left, clientY: box.top });
    reveal({
      ...toLayout(viewport, corner),
      width: box.width / viewport.scale,
      height: box.height / viewport.scale,
    });
  };

  const select = (target: EventTarget) => {
    const personId = personIdOf(target);
    if (personId !== null && personId === selectedPersonId) showSelected();
    onSelectPerson(personId);
  };

  const lastClick = useRef({ time: -Infinity, x: 0, y: 0 });

  const handleClick = (event: MouseEvent) => {
    // A click without a pointer, as from a screen reader, has no detail.
    if (event.detail > 0 && pointer.wasDragged()) return;
    if (event.detail > 0) {
      const { time, x, y } = lastClick.current;
      const { timeStamp, clientX, clientY } = event;
      lastClick.current = { time: timeStamp, x: clientX, y: clientY };
      // The first click may have moved another card under the pointer. Safari
      // on a phone does not count clicks.
      if (
        timeStamp - time < DOUBLE_CLICK.time &&
        Math.hypot(clientX - x, clientY - y) < DOUBLE_CLICK.distance
      )
        return;
    }
    select(event.target);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const actions: Partial<Record<string, () => void>> = {
      Enter: () => select(event.target),
      ' ': () => select(event.target),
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
    const card = findCard(personIdOf(event.target));
    if (!card) return;
    setFocusedPersonId(card.personId);
    if (leftWindowFrom.current !== event.target) reveal(card.rect);
  };

  const handleBlur = (event: FocusEvent) => {
    setFocusedPersonId(null);
    // Focus stays in place when the whole window loses it. Coming back must not
    // move the map.
    leftWindowFrom.current =
      document.activeElement === event.target ? event.target : null;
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
      : getMapArea(layout);
  const scale = viewport?.scale ?? 1;

  return (
    <div
      ref={containerRef}
      className={cn('relative size-full overflow-clip', className)}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* First, so the keyboard reaches it before all the cards. */}
      {viewport && (
        <MapViewportContext
          value={{
            scale: viewport.scale,
            toScreen: point => toScreen(viewport, point),
            reveal: revealElement,
          }}
        >
          <div
            className="pointer-events-none absolute inset-0 z-10 print:hidden"
            onFocus={event => revealElement(event.target)}
          >
            {overlay}
          </div>
        </MapViewportContext>
      )}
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
        onBlur={handleBlur}
        {...pointer.handlers}
      >
        <CardRing
          kind="selected"
          rect={rectOf(selectedPersonId)}
          scale={scale}
        />
        <CardRing kind="focused" rect={rectOf(focusedPersonId)} scale={scale} />
        <CardRing kind="drop" rect={rectOf(dropTarget)} scale={scale} />
      </MapSvg>
      {dropTarget === 'empty' && (
        <div className="pointer-events-none absolute inset-2 rounded-lg border-2 border-dashed border-accent" />
      )}
      <div
        ref={controlsRef}
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-wrap-reverse items-end justify-end gap-2 pt-2 pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] *:pointer-events-auto print:hidden"
      >
        {notice}
        <ZoomControls
          onZoomIn={() => zoom(ZOOM_STEP)}
          onZoomOut={() => zoom(1 / ZOOM_STEP)}
          onFit={fit}
        />
      </div>
    </div>
  );
}

function personIdOf(target: EventTarget): PersonId | null {
  if (!(target instanceof Element)) return null;
  const card = target.closest('[data-person-id]');
  return card?.getAttribute('data-person-id') ?? null;
}
