import type { LayoutResult, TextLine, TextStyle } from '@/layout';
import {
  type Color,
  createCanvas,
  getDifference,
  getMiddleColor,
  releaseCanvas,
} from './canvas';
import { getPaperArea } from './drawing';
import type { ExportPhoto } from './export-photos';

/** Per colour channel. JPEG and scaling change colours a little. */
const COLOR_TOLERANCE = 24;
/** Two fonts closer than this look the same, such as for letters neither has. */
const SAME_FONT = 2;
const INK = '#3b3530';
/** `MapSvg` draws text this much larger and scales it down, for exact widths. */
const TEXT_SCALE = 10;

const FONTS: Readonly<
  Record<TextStyle['family'], { map: string; fallback: string }>
> = {
  sans: { map: 'mapSans', fallback: "'Source Sans 3', sans-serif" },
  serif: { map: 'mapSerif', fallback: "'Source Serif 4', serif" },
};

interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface TextSample {
  readonly area: Area;
  readonly right: Uint8ClampedArray;
  readonly wrong: Uint8ClampedArray;
}

export interface CheckOptions {
  readonly layout: LayoutResult;
  readonly photos: ReadonlyMap<string, ExportPhoto>;
  /** Pixels per point. */
  readonly scale: number;
}

export interface DrawingCheck {
  readonly photoCount: number;
  readonly countMissingPhotos: (context: CanvasRenderingContext2D) => number;
  readonly hasMapFonts: (context: CanvasRenderingContext2D) => boolean;
}

/** The longest line in each font, because it tells most about the font. */
function pickLines(layout: LayoutResult): readonly TextLine[] {
  const longest = new Map<string, TextLine>();
  for (const { lines, portrait } of layout.cards) {
    const all = portrait.photoId ? lines : [...lines, portrait.initials];
    for (const line of all) {
      const key = `${line.style.family} ${line.style.weight}`;
      const length = longest.get(key)?.text.length ?? 0;
      if (line.text.length > length) longest.set(key, line);
    }
  }
  return [...longest.values()].filter(({ anchor }) => anchor === 'middle');
}

async function createTextSample(
  line: TextLine,
  { layout, scale }: CheckOptions
): Promise<TextSample | null> {
  const { size, weight, family } = line.style;
  const { map, fallback } = FONTS[family];
  await document.fonts.load(`${weight} 20px ${map}`, line.text);
  const paper = getPaperArea(layout);
  const halfWidth = (line.text.length * size) / 3;
  const area = {
    x: Math.round((line.x - halfWidth - paper.x) * scale),
    y: Math.round((line.baseline - size - paper.y) * scale),
    width: Math.ceil(2 * halfWidth * scale),
    height: Math.ceil(size * 1.3 * scale),
  };
  const draw = (font: string) => {
    const context = createCanvas(area.width, area.height);
    if (!context) return null;
    context.fillStyle = INK;
    context.textAlign = 'center';
    context.font = `${weight} ${size * TEXT_SCALE}px ${font}`;
    context.setTransform(
      scale / TEXT_SCALE,
      0,
      0,
      scale / TEXT_SCALE,
      (line.x - paper.x) * scale - area.x,
      (line.baseline - paper.y) * scale - area.y
    );
    context.fillText(line.text, 0, 0);
    const { data } = context.getImageData(0, 0, area.width, area.height);
    releaseCanvas(context.canvas);
    return data;
  };
  const [right, wrong] = [draw(`${map}, ${fallback}`), draw(fallback)];
  if (!right || !wrong || getDifference(right, wrong) < SAME_FONT) return null;
  return { area, right, wrong };
}

const isAlike = (one: Color, other: Color) =>
  one.every(
    (channel, index) => Math.abs(channel - other[index]) < COLOR_TOLERANCE
  );

/** Tells whether the photos and fonts inside an SVG have reached the canvas. */
export async function createDrawingCheck(
  options: CheckOptions
): Promise<DrawingCheck> {
  const { layout, photos, scale } = options;
  const paper = getPaperArea(layout);
  const expected = layout.cards.flatMap(({ portrait }) => {
    const photo = photos.get(portrait.photoId ?? '');
    return photo ? { portrait, color: photo.color } : [];
  });
  const samples = await Promise.all(
    pickLines(layout).map(line => createTextSample(line, options))
  );
  const texts = samples.filter(sample => sample !== null);
  return {
    photoCount: expected.length,
    countMissingPhotos: context =>
      expected.filter(({ portrait: { cx, cy, radius }, color }) => {
        const middle = getMiddleColor(context, {
          x: (cx - paper.x) * scale,
          y: (cy - paper.y) * scale,
          side: 2 * radius * scale * 0.88,
        });
        return !isAlike(middle, color);
      }).length,
    hasMapFonts: context =>
      texts.every(({ area, right, wrong }) => {
        const { x, y, width, height } = area;
        const { data } = context.getImageData(x, y, width, height);
        return getDifference(data, right) < getDifference(data, wrong) * 0.8;
      }),
  };
}
