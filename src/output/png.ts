import { createCanvas, getDifference, releaseCanvas } from './canvas';
import { type Drawing, getPaperArea } from './drawing';
import { createDrawingCheck, type DrawingCheck } from './drawing-check';
import { createExportPhotos } from './export-photos';
import { createFontStyles } from './fonts';
import { setResolution } from './png-resolution';
import { createStandaloneSvg } from './standalone-svg';

const POINTS_PER_INCH = 72;
/** Browsers limit the size of a canvas, and phones have the lowest limit. */
const RESOLUTIONS = [300, 250, 200, 150, 100] as const;
export const [BEST_RESOLUTION] = RESOLUTIONS;
const [LOWEST_RESOLUTION] = RESOLUTIONS.slice(-1);

const MAX_DRAWS = 20;
const DRAW_PAUSE_MS = 100;
const PREVIEW_WIDTH = 480;
/** Mean difference from white per colour channel. One small card is above it. */
const BLANK_LIMIT = 0.05;

export interface Png {
  readonly content: Blob;
  /** Dots per inch of paper. */
  readonly resolution: number;
  /** Of photos on the map that are not in the image. */
  readonly lostPhotoCount: number;
  readonly hasMapFonts: boolean;
}

interface DrawResult {
  readonly missingPhotoCount: number;
  readonly hasMapFonts: boolean;
  /** Nothing of the map is there. */
  readonly isBlank: boolean;
}

const pause = (milliseconds: number) =>
  new Promise(resolve => setTimeout(resolve, milliseconds));

/**
 * Safari reports an SVG as loaded before the photos and fonts inside it are
 * decoded, and draws it without them. So this draws until all of them are there
 * and nothing changes any more.
 */
async function drawCompletely(
  image: HTMLImageElement,
  context: CanvasRenderingContext2D,
  check: DrawingCheck
): Promise<DrawResult> {
  const { width, height } = context.canvas;
  const preview = createCanvas(
    PREVIEW_WIDTH,
    Math.round((PREVIEW_WIDTH * height) / width)
  );
  if (!preview) throw new Error('This browser has no room for a preview.');
  const readPreview = () => {
    const { canvas } = preview;
    preview.drawImage(context.canvas, 0, 0, canvas.width, canvas.height);
    return preview.getImageData(0, 0, canvas.width, canvas.height).data;
  };
  const blank = readPreview();
  let previous = blank;
  try {
    for (let count = 1; ; count += 1) {
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      const current = readPreview();
      const result = {
        missingPhotoCount: check.countMissingPhotos(context),
        hasMapFonts: check.hasMapFonts(context),
        isBlank: getDifference(current, blank) < BLANK_LIMIT,
      };
      const isComplete =
        !result.isBlank &&
        result.hasMapFonts &&
        result.missingPhotoCount === 0 &&
        getDifference(current, previous) === 0;
      if (isComplete || count === MAX_DRAWS) return result;
      previous = current;
      // Each draw needs the time after the one before.
      // react-doctor-disable-next-line react-doctor/async-await-in-loop
      await pause(DRAW_PAUSE_MS);
    }
  } finally {
    releaseCanvas(preview.canvas);
  }
}

/** The image is only good inside `draw`, because Safari may read it again. */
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
  const { page, cards } = layout;
  const photoIds = cards.flatMap(({ portrait }) => portrait.photoId ?? []);
  const [fontStyles, photos] = await Promise.all([
    createFontStyles(),
    createExportPhotos(new Set(photoIds), drawing.photos),
  ]);
  const photoUrls = new Map(
    [...photos].map(([id, photo]) => [id, photo.dataUrl])
  );

  /** Null when the browser cannot draw the map at this resolution. */
  async function draw(resolution: number): Promise<Png | null> {
    const width = Math.round((page.width * resolution) / POINTS_PER_INCH);
    const height = Math.round((page.height * resolution) / POINTS_PER_INCH);
    const context = createCanvas(width, height);
    if (!context) return null;
    try {
      const check = await createDrawingCheck({
        layout,
        photos,
        scale: width / getPaperArea(layout).width,
      });
      const svg = createStandaloneSvg({
        drawing,
        photos: photoUrls,
        fontStyles,
        width,
        height,
      });
      const { isBlank, hasMapFonts, missingPhotoCount } = await withImage(
        svg,
        image => drawCompletely(image, context, check)
      );
      const isWithoutPhotos =
        missingPhotoCount > 0 && missingPhotoCount === check.photoCount;
      if (isBlank || (isWithoutPhotos && resolution > LOWEST_RESOLUTION))
        return null;
      const content = await new Promise<Blob | null>(resolve =>
        context.canvas.toBlob(resolve, 'image/png')
      );
      if (!content) return null;
      return {
        content: await setResolution(content, resolution),
        resolution,
        lostPhotoCount: photoIds.length - check.photoCount + missingPhotoCount,
        hasMapFonts,
      };
    } finally {
      releaseCanvas(context.canvas);
    }
  }

  for (const resolution of RESOLUTIONS) {
    // Large canvases one after the other, so that memory is enough.
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    const png = await draw(resolution);
    if (png) return png;
  }
  throw new Error('This browser cannot make an image of this map.');
}
