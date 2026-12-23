export interface ImageSize {
  readonly width: number;
  readonly height: number;
}

/** A square part of an image, in its pixels, from the top left corner. */
export interface Crop {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export const MAX_ZOOM = 5;

function clamp(value: number, max: number): number {
  return Math.min(Math.max(value, 0), Math.max(max, 0));
}

function keepInside({ x, y, size }: Crop, image: ImageSize): Crop {
  return {
    x: clamp(x, image.width - size),
    y: clamp(y, image.height - size),
    size,
  };
}

/** The largest square. In a tall photo it sits above the middle, where faces are. */
export function startCrop({ width, height }: ImageSize): Crop {
  const size = Math.min(width, height);
  return { x: (width - size) / 2, y: (height - size) / 3, size };
}

export function moveCrop(
  crop: Crop,
  image: ImageSize,
  { x, y }: { readonly x: number; readonly y: number }
): Crop {
  return keepInside({ ...crop, x: crop.x + x, y: crop.y + y }, image);
}

/** 1 for the largest square. */
export function zoomOf(crop: Crop, image: ImageSize): number {
  return Math.min(image.width, image.height) / crop.size;
}

/** Keeps the middle of the crop in place, except at the edges of the image. */
export function zoomCrop(crop: Crop, image: ImageSize, zoom: number): Crop {
  const factor = Math.min(Math.max(zoom, 1), MAX_ZOOM);
  const size = Math.min(image.width, image.height) / factor;
  const shift = (crop.size - size) / 2;
  return keepInside({ x: crop.x + shift, y: crop.y + shift, size }, image);
}
