import type { LayoutResult, Portrait } from '@/layout';
import { type Drawing, getPaperArea } from './drawing';
import {
  type Color,
  createExportPhotos,
  type ExportPhoto,
  getMiddleColor,
} from './export-photos';
import { createFontStyles } from './fonts';
import { createStandaloneSvg } from './standalone-svg';

const POINTS_PER_INCH = 72;
/** Browsers limit the size of a canvas, and phones have the lowest limit. */
const RESOLUTIONS = [300, 250, 200, 150, 100] as const;
export const [BEST_RESOLUTION] = RESOLUTIONS;

const MAX_DRAWS = 20;
const MIN_DRAWS = 3;
const DRAW_PAUSE_MS = 100;
/** Per colour channel. JPEG and scaling change colours a little. */
const COLOR_TOLERANCE = 24;
const PREVIEW_WIDTH = 480;

export interface Png {
  readonly content: Blob;
  /** Dots per inch of paper. */
  readonly resolution: number;
  /** Of photos on the map that are not in the image. */
  readonly lostPhotoCount: number;
}

type Photos = ReadonlyMap<string, ExportPhoto>;

/** Null when this browser cannot make a canvas this large. */
function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  try {
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    // Above the limit, some browsers draw nothing and report no error.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    const [red] = context.getImageData(width - 1, height - 1, 1, 1).data;
    return red === 255 ? { canvas, context } : null;
  } catch {
    return null;
  }
}

/** Safari frees the memory of a canvas late unless it is empty. */
function release(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

const isAlike = (one: Color, other: Color) =>
  one.every(
    (channel, index) => Math.abs(channel - other[index]) < COLOR_TOLERANCE
  );

function countMissingPhotos(
  context: CanvasRenderingContext2D,
  layout: LayoutResult,
  photos: Photos,
  scale: number
): number {
  const area = getPaperArea(layout);
  const isMissing = ({ cx, cy, radius, photoId = '' }: Portrait) => {
    const photo = photos.get(photoId);
    if (!photo) return false;
    const middle = getMiddleColor(context, {
      x: (cx - area.x) * scale,
      y: (cy - area.y) * scale,
      side: 2 * radius * scale * 0.88,
    });
    return !isAlike(middle, photo.color);
  };
  return layout.cards.filter(({ portrait }) => isMissing(portrait)).length;
}

function readPreview(canvas: HTMLCanvasElement): Uint8ClampedArray {
  const preview = document.createElement('canvas');
  preview.width = PREVIEW_WIDTH;
  preview.height = Math.round((PREVIEW_WIDTH * canvas.height) / canvas.width);
  const context = preview.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser has no room for a preview.');
  context.drawImage(canvas, 0, 0, preview.width, preview.height);
  return context.getImageData(0, 0, preview.width, preview.height).data;
}

const isSame = (one: Uint8ClampedArray, other: Uint8ClampedArray) =>
  one.every((value, index) => value === other[index]);

const pause = (milliseconds: number) =>
  new Promise(resolve => setTimeout(resolve, milliseconds));

/**
 * Safari reports an SVG as loaded before the photos and fonts inside it are
 * decoded, and draws it without them. So this draws until every photo is there and
 * nothing changes any more. Resolves with the number of photos still missing.
 */
async function drawCompletely(
  image: HTMLImageElement,
  context: CanvasRenderingContext2D,
  countMissing: () => number
): Promise<number> {
  const { canvas } = context;
  let previous: Uint8ClampedArray | undefined;
  for (let count = 1; ; count += 1) {
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const missing = countMissing();
    const preview = readPreview(canvas);
    const isSettled = previous !== undefined && isSame(previous, preview);
    if (missing === 0 && isSettled && count >= MIN_DRAWS) return 0;
    if (count === MAX_DRAWS) return missing;
    previous = preview;
    // Each draw needs the time after the one before.
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    await pause(DRAW_PAUSE_MS);
  }
}

/** The image is only good inside `draw`, because Safari may read it again to draw. */
async function withImage<Result>(
  svg: string,
  draw: (image: HTMLImageElement) => Promise<Result>
): Promise<Result> {
  // react-doctor-disable-next-line react-doctor/no-create-object-url-without-revoke
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return await draw(image);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The whole page as an image, at the best resolution this browser can make. */
export async function createPng(drawing: Drawing): Promise<Png> {
  const { layout } = drawing;
  const photoIds = new Set(
    layout.cards.flatMap(({ portrait }) => portrait.photoId ?? [])
  );
  const [fontStyles, photos] = await Promise.all([
    createFontStyles(),
    createExportPhotos(photoIds, drawing.photos),
  ]);
  const unreadable = layout.cards.filter(
    ({ portrait: { photoId } }) => photoId && !photos.has(photoId)
  ).length;

  for (const resolution of RESOLUTIONS) {
    const pixelsPerPoint = resolution / POINTS_PER_INCH;
    const width = Math.round(layout.page.width * pixelsPerPoint);
    const height = Math.round(layout.page.height * pixelsPerPoint);
    const target = createCanvas(width, height);
    if (!target) continue;
    const { canvas, context } = target;
    const svg = createStandaloneSvg({
      drawing,
      photos: new Map([...photos].map(([id, { dataUrl }]) => [id, dataUrl])),
      fontStyles,
      width,
      height,
    });
    const scale = width / getPaperArea(layout).width;
    const missing = await withImage(svg, image =>
      drawCompletely(image, context, () =>
        countMissingPhotos(context, layout, photos, scale)
      )
    );
    const content = await new Promise<Blob | null>(resolve =>
      canvas.toBlob(resolve, 'image/png')
    );
    release(canvas);
    if (content)
      return { content, resolution, lostPhotoCount: unreadable + missing };
  }
  throw new Error('This browser cannot make an image of this size.');
}
