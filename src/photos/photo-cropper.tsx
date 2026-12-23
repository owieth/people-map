'use client';

import { Slider } from '@base-ui/react/slider';
import { type KeyboardEvent, type PointerEvent, useId, useRef } from 'react';
import { type Crop, MAX_ZOOM, moveCrop, zoomCrop, zoomOf } from './crop';

/** Of the square in which the photo moves, in CSS pixels. */
const VIEW_SIZE = 256;
const KEY_STEP = 8;

const ARROWS: Partial<Record<string, readonly [x: number, y: number]>> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
};

export interface PhotoCropperProps {
  readonly image: HTMLImageElement;
  readonly crop: Crop;
  readonly onCropChange: (crop: Crop) => void;
}

/** Moves and zooms a photo behind a round window, as it will look on the map. */
export function PhotoCropper({ image, crop, onCropChange }: PhotoCropperProps) {
  const hintId = useId();
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const size = { width: image.naturalWidth, height: image.naturalHeight };
  const scale = VIEW_SIZE / crop.size;

  /** The photo follows, so the crop goes the other way. */
  function movePhoto(x: number, y: number) {
    onCropChange(moveCrop(crop, size, { x: -x / scale, y: -y / scale }));
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    lastPoint.current = { x: event.clientX, y: event.clientY };
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const last = lastPoint.current;
    if (!event.isPrimary || !last) return;
    lastPoint.current = { x: event.clientX, y: event.clientY };
    movePhoto(event.clientX - last.x, event.clientY - last.y);
  }

  function endDrag() {
    lastPoint.current = null;
  }

  function moveByKey(event: KeyboardEvent) {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    movePhoto(...arrow);
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        role="application"
        tabIndex={0}
        aria-label="Position of the photo"
        aria-describedby={hintId}
        onKeyDown={moveByKey}
        onPointerDown={startDrag}
        onPointerMove={drag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className="relative size-64 cursor-move touch-none overflow-hidden rounded-md bg-line select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {/* A file from this computer, which next/image cannot load. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image.src}
          alt=""
          draggable={false}
          className="absolute top-0 left-0 max-w-none origin-top-left"
          style={{
            width: size.width,
            height: size.height,
            transform: `scale(${scale}) translate(${-crop.x}px, ${-crop.y}px)`,
          }}
        />
        <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_9999px] shadow-card/70 outline-1 outline-card" />
      </div>
      <Slider.Root
        value={zoomOf(crop, size)}
        min={1}
        max={MAX_ZOOM}
        step={0.1}
        thumbAlignment="edge"
        onValueChange={zoom => onCropChange(zoomCrop(crop, size, zoom))}
        className="flex w-64 items-center gap-3 text-sm"
      >
        <Slider.Label>Zoom</Slider.Label>
        <Slider.Control className="flex h-9 flex-1 touch-none items-center select-none">
          <Slider.Track className="h-1 w-full rounded-full bg-line">
            <Slider.Indicator className="rounded-full bg-accent" />
            <Slider.Thumb className="size-5 rounded-full border border-accent bg-card has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent" />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
      <p id={hintId} className="text-sm text-pretty text-ink-muted">
        Drag the photo or use the arrow keys to move it.
      </p>
    </div>
  );
}
