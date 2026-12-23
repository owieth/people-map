import type { PhotoUrls } from '@/map-view';
import type { PhotoId } from '@/model';
import {
  type Color,
  createCanvas,
  getMiddleColor,
  releaseCanvas,
} from './canvas';

/** Enough for the largest portrait at the highest resolution. */
const MAX_SIDE = 640;
/** Below this, rounding to whole pixels changes the colour of the middle. */
const MIN_SIDE = 64;

export interface ExportPhoto {
  /** Holds the photo, cut to the square the map shows. */
  readonly dataUrl: string;
  /** Of its middle, to recognise it in the finished image. */
  readonly color: Color;
}

async function createExportPhoto(url: string): Promise<ExportPhoto> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const { naturalWidth, naturalHeight } = image;
  const cut = Math.min(naturalWidth, naturalHeight);
  const side = Math.min(Math.max(cut, MIN_SIDE), MAX_SIDE);
  // JPEG has no transparency, and the paper is white like the canvas.
  const context = createCanvas(side, side);
  if (!context) throw new Error('This browser has no room for a photo.');
  const [left, top] = [(naturalWidth - cut) / 2, (naturalHeight - cut) / 2];
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, left, top, cut, cut, 0, 0, side, side);
  const photo = {
    dataUrl: context.canvas.toDataURL('image/jpeg', 0.95),
    color: getMiddleColor(context, { x: side / 2, y: side / 2, side }),
  };
  releaseCanvas(context.canvas);
  return photo;
}

/** Leaves out the photos this browser cannot read; the map shows initials then. */
export async function createExportPhotos(
  ids: ReadonlySet<PhotoId>,
  urls: PhotoUrls
): Promise<ReadonlyMap<PhotoId, ExportPhoto>> {
  const entries = await Promise.all(
    [...ids].map(async id => {
      const url = urls.get(id);
      const photo = url && (await createExportPhoto(url).catch(() => null));
      return photo ? ([[id, photo]] as const) : [];
    })
  );
  return new Map(entries.flat());
}
