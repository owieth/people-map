'use client';

import { Slider } from '@base-ui/react/slider';
import { type KeyboardEvent, type PointerEvent, useId, useRef } from 'react';
import { type Crop, MAX_ZOOM, moveCrop, zoomCrop, zoomOf } from './crop';

/** Of the visible square. */
const KEY_STEP = 1 / 32;

const percent = (share: number) => `${share * 100}%`;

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

/**
 * Moves and zooms a photo behind a round window, as it will look on the map.
 * On a short screen its parts stand in two columns of the grid around it.
 */
export function PhotoCropper({ image, crop, onCropChange }: PhotoCropperProps) {
  const hintId = useId();
  const dragStart = useRef<{ x: number; y: number; crop: Crop } | null>(null);
  const size = { width: image.naturalWidth, height: image.naturalHeight };

  /**
   * By shares of the visible square. The photo follows, so the crop goes the
   * other way.
   */
  function movePhoto(from: Crop, x: number, y: number) {
    onCropChange(
      moveCrop(from, size, { x: -x * from.size, y: -y * from.size })
    );
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStart.current = { x: event.clientX, y: event.clientY, crop };
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const start = dragStart.current;
    if (!event.isPrimary || !start) return;
    const { width } = event.currentTarget.getBoundingClientRect();
    movePhoto(
      start.crop,
      (event.clientX - start.x) / width,
      (event.clientY - start.y) / width
    );
  }

  function endDrag() {
    dragStart.current = null;
  }

  function moveByKey(event: KeyboardEvent) {
    const arrow = ARROWS[event.key];
    if (!arrow || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    movePhoto(crop, ...arrow);
  }

  return (
    <div className="flex flex-col items-center gap-3 short:contents">
      <div
        role="application"
        tabIndex={0}
        aria-label="Position of the photo"
        aria-describedby={hintId}
        onKeyDown={moveByKey}
        onPointerDown={startDrag}
        onPointerMove={drag}
        onLostPointerCapture={endDrag}
        className="relative aspect-square w-64 max-w-full cursor-move touch-none overflow-hidden rounded-md bg-line select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent short:col-start-1 short:row-[1/span_4] short:mr-6 short:w-[min(16rem,calc(100dvh-8rem),30vw)]"
      >
        {/* A file from this computer, which next/image cannot load. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image.src}
          alt=""
          draggable={false}
          className="absolute top-0 left-0 max-w-none origin-top-left bg-white"
          style={{
            width: percent(size.width / crop.size),
            height: percent(size.height / crop.size),
            transform: `translate(${percent(-crop.x / size.width)}, ${percent(-crop.y / size.height)})`,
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
        className="flex w-64 max-w-full items-center gap-3 text-sm short:col-start-2 short:w-full"
      >
        <Slider.Label>Zoom</Slider.Label>
        <Slider.Control className="flex h-9 flex-1 touch-none items-center select-none pointer-coarse:h-11">
          <Slider.Track className="h-1 w-full rounded-full bg-line">
            <Slider.Indicator className="rounded-full bg-accent" />
            <Slider.Thumb className="size-5 rounded-full border border-accent bg-card has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent" />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
      <p
        id={hintId}
        className="text-sm text-pretty text-ink-muted short:col-start-2"
      >
        Drag the photo or use the arrow keys to move it.
      </p>
    </div>
  );
}
