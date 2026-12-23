import type { PhotoUrls } from '@/map-view';
import type { PhotoId } from '@/model';

/** Enough for the largest portrait at the highest resolution. */
const MAX_SIDE = 640;

export type Color = readonly [red: number, green: number, blue: number];

export interface ExportPhoto {
  /** Holds the whole photo, cut to the square the map shows. */
  readonly dataUrl: string;
  /** Of its middle, to recognise it in the finished image. */
  readonly color: Color;
}

/** Of a square in the middle, half as wide as `side`, around `x` and `y`. */
export function getMiddleColor(
  context: CanvasRenderingContext2D,
  { x, y, side }: { x: number; y: number; side: number }
): Color {
  const size = Math.max(1, Math.round(side / 2));
  const { data } = context.getImageData(
    Math.round(x - size / 2),
    Math.round(y - size / 2),
    size,
    size
  );
  const total = [0, 0, 0];
  for (let index = 0; index < data.length; index += 4) {
    total[0] += data[index];
    total[1] += data[index + 1];
    total[2] += data[index + 2];
  }
  const count = data.length / 4;
  return [total[0] / count, total[1] / count, total[2] / count];
}

async function createExportPhoto(url: string): Promise<ExportPhoto> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const cut = Math.min(image.naturalWidth, image.naturalHeight);
  const side = Math.min(cut, MAX_SIDE);
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser has no room for a photo.');
  // JPEG has no transparency, and the paper is white.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, side, side);
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    image,
    (image.naturalWidth - cut) / 2,
    (image.naturalHeight - cut) / 2,
    cut,
    cut,
    0,
    0,
    side,
    side
  );
  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.95),
    color: getMiddleColor(context, { x: side / 2, y: side / 2, side }),
  };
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
