import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from 'react';
import type { LayoutResult, Point, Rect } from '@/layout';
import type { PersonId } from '@/model';
import {
  clampViewport,
  fitSelected,
  fitViewport,
  followLayout,
  getMapArea,
  isOnScreen,
  panBy,
  revealRect,
  zoomAt,
  type Size,
  type Viewport,
} from './viewport';

/** A finger is less steady than a mouse. */
const DRAG_THRESHOLD = { mouse: 4, touch: 10 } as const;
const MAX_WHEEL_STEP = 30;
const LINE_HEIGHT = 16;

/** Only Safari has these events, for pinching on a trackpad. */
interface GestureEvent extends UIEvent {
  readonly scale: number;
  readonly clientX: number;
  readonly clientY: number;
}

function middle(points: readonly Point[]): Point {
  const [a, b = a] = points;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function spread(points: readonly Point[]): number {
  const [a, b = a] = points;
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Pixels per wheel step; Firefox may count in lines or pages. */
function wheelUnit({ deltaMode }: WheelEvent, pageHeight: number): number {
  if (deltaMode === WheelEvent.DOM_DELTA_LINE) return LINE_HEIGHT;
  return deltaMode === WheelEvent.DOM_DELTA_PAGE ? pageHeight : 1;
}

/** Zoom and pan by wheel, trackpad, pointer and touch. */
export function useViewport(
  containerRef: RefObject<HTMLElement | null>,
  /** Covers the lower edge of the view, so nothing is revealed behind it. */
  controlsRef: RefObject<HTMLElement | null>,
  layout: LayoutResult,
  selectedPersonId: PersonId | null
) {
  const area = getMapArea(layout);
  const [size, setSize] = useState<Size | null>(null);
  // While null the map fits by itself, also after a resize.
  const [moved, setMoved] = useState<Viewport | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const dragStart = useRef<Point | null>(null);
  const isDragging = useRef(false);

  // Asking for the whole map wins until another person is selected.
  const [wholeMapFor, setWholeMapFor] = useState<PersonId | null>(null);
  if (wholeMapFor !== null && wholeMapFor !== selectedPersonId)
    setWholeMapFor(null);

  const selectedRect = layout.cards.find(
    card => card.personId === selectedPersonId
  )?.rect;

  const place = (viewport: Viewport | null, within: Size) => {
    if (viewport) return clampViewport(viewport, area, within);
    return selectedRect && wholeMapFor !== selectedPersonId
      ? fitSelected(area, within, selectedRect)
      : fitViewport(area, within);
  };

  // While drawing, so no frame shows the cards in the wrong place.
  const [placedLayout, setPlacedLayout] = useState(layout);
  if (layout !== placedLayout) {
    setPlacedLayout(layout);
    if (moved && size)
      setMoved(
        followLayout(moved, size, placedLayout, layout, selectedPersonId)
      );
  }

  const viewport = size && place(moved, size);

  const change = (next: (current: Viewport, size: Size) => Viewport) => {
    if (!size) return;
    setMoved(current => {
      const placed = place(current, size);
      const changed = next(placed, size);
      // Staying put must not end the automatic fit.
      return changed === placed ? current : clampViewport(changed, area, size);
    });
  };

  const zoom = (factor: number, anchor?: Point) =>
    change((current, { width, height }) =>
      zoomAt(current, anchor ?? { x: width / 2, y: height / 2 }, factor, area, {
        width,
        height,
      })
    );

  const reveal = (rect: Rect) => {
    const bottomInset = controlsRef.current?.offsetHeight ?? 0;
    change((current, within) =>
      moved === null && isOnScreen(current, rect, within)
        ? current
        : revealRect(current, rect, within, bottomInset)
    );
  };

  const isSelectedOnMap = selectedRect !== undefined;
  const revealSelected = useEffectEvent(() => {
    if (selectedRect) reveal(selectedRect);
  });
  // A new person is selected before the layout has a card for them.
  useEffect(() => revealSelected(), [selectedPersonId, isSelectedOnMap]);

  const pointIn = (event: { clientX: number; clientY: number }): Point => {
    const box = containerRef.current?.getBoundingClientRect();
    return {
      x: event.clientX - (box?.left ?? 0),
      y: event.clientY - (box?.top ?? 0),
    };
  };

  const onWheel = useEffectEvent((event: WheelEvent) => {
    event.preventDefault();
    const unit = wheelUnit(event, size?.height ?? 0);
    if (event.ctrlKey || event.metaKey) {
      const step = Math.min(
        Math.max(event.deltaY * unit, -MAX_WHEEL_STEP),
        MAX_WHEEL_STEP
      );
      zoom(Math.exp(-step / 100), pointIn(event));
    } else {
      change(current =>
        panBy(current, -event.deltaX * unit, -event.deltaY * unit)
      );
    }
  });

  const lastGestureScale = useRef(1);
  const onGesture = useEffectEvent((event: Event) => {
    event.preventDefault();
    const { scale, clientX, clientY } = event as GestureEvent;
    // On a touch screen the pointer events already cover the pinch.
    if (event.type === 'gesturechange' && pointers.current.size === 0)
      zoom(scale / lastGestureScale.current, pointIn({ clientX, clientY }));
    lastGestureScale.current = scale;
  });

  const onResize = useEffectEvent((next: Size | null) => {
    setSize(next);
    // A panel that opens must not hide the selected card.
    const wasVisible =
      size &&
      viewport &&
      selectedRect &&
      isOnScreen(viewport, selectedRect, size);
    if (!next || !wasVisible) return;
    const bottomInset = controlsRef.current?.offsetHeight ?? 0;
    setMoved(
      current =>
        current &&
        revealRect(
          clampViewport(current, area, next),
          selectedRect,
          next,
          bottomInset
        )
    );
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      onResize(width > 0 && height > 0 ? { width, height } : null);
    });
    observer.observe(container);
    // React listens passively, which would not stop the page from zooming.
    const active = { passive: false };
    const handleWheel = (event: WheelEvent) => onWheel(event);
    const handleGesture = (event: Event) => onGesture(event);
    container.addEventListener('wheel', handleWheel, active);
    container.addEventListener('gesturestart', handleGesture, active);
    container.addEventListener('gesturechange', handleGesture, active);
    return () => {
      observer.disconnect();
      container.removeEventListener('wheel', handleWheel);
      container.removeEventListener('gesturestart', handleGesture);
      container.removeEventListener('gesturechange', handleGesture);
    };
  }, [containerRef]);

  const endPointer = (event: PointerEvent) => {
    pointers.current.delete(event.pointerId);
  };

  return {
    size,
    viewport,
    zoom,
    fit: () => {
      setMoved(null);
      setWholeMapFor(selectedPersonId);
    },
    pan: (dx: number, dy: number) => change(current => panBy(current, dx, dy)),
    reveal,
    pointIn,
    /** True for the click that a browser sends at the end of a drag. */
    wasDragged: () => isDragging.current,
    handlers: {
      onPointerDown: (event: PointerEvent) => {
        if (event.button !== 0) return;
        if (pointers.current.size === 0) {
          dragStart.current = pointIn(event);
          isDragging.current = false;
        }
        pointers.current.set(event.pointerId, pointIn(event));
      },
      onPointerMove: (event: PointerEvent) => {
        // The button was released where no event reached the map.
        if (event.buttons === 0) endPointer(event);
        const before = [...pointers.current.values()];
        if (!pointers.current.has(event.pointerId) || !dragStart.current)
          return;
        const point = pointIn(event);
        if (!isDragging.current) {
          const threshold =
            DRAG_THRESHOLD[event.pointerType === 'touch' ? 'touch' : 'mouse'];
          if (spread([dragStart.current, point]) < threshold) return;
          isDragging.current = true;
        }
        // Not on pointer down: a captured pointer sends its click elsewhere.
        event.currentTarget.setPointerCapture(event.pointerId);
        pointers.current.set(event.pointerId, point);
        const after = [...pointers.current.values()];
        const from = middle(before);
        const to = middle(after);
        const factor =
          after.length > 1 ? spread(after) / Math.max(spread(before), 1) : 1;
        change((current, within) =>
          panBy(
            zoomAt(current, from, factor, area, within),
            to.x - from.x,
            to.y - from.y
          )
        );
      },
      onPointerUp: endPointer,
      onPointerCancel: endPointer,
    },
  };
}
