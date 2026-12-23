import { FONT_METRICS } from './font-metrics';
import type { TextMeasurer, TextStyle } from './types';

interface Font {
  readonly unitsPerEm: number;
  readonly ascent: number;
  readonly descent: number;
  readonly widths: ReadonlyMap<number, number>;
}

const COMBINING_MARK = /[\p{M}\p{Cf}]/u;

function decodeWidths(encoded: string): ReadonlyMap<number, number> {
  const widths = new Map<number, number>();
  for (const run of encoded.split(' ')) {
    const [start = '', list = ''] = run.split(':');
    let codePoint = Number.parseInt(start, 16);
    for (const entry of list.split(',')) {
      const [width = '0', repeat = '1'] = entry.split('*');
      for (let count = Number(repeat); count > 0; count -= 1) {
        widths.set(codePoint, Number(width));
        codePoint += 1;
      }
    }
  }
  return widths;
}

const FONTS: Readonly<Record<string, Font>> = Object.fromEntries(
  Object.entries(FONT_METRICS).map(([key, metrics]) => [
    key,
    { ...metrics, widths: decodeWidths(metrics.widths) },
  ])
);

function fontOf({ family, weight }: TextStyle): Font {
  const font = FONTS[family === 'serif' ? 'serif-600' : `${family}-${weight}`];
  if (!font) throw new Error(`There are no metrics for ${family} ${weight}.`);
  return font;
}

/**
 * Adds up the advance widths of the map fonts. It leaves out kerning, which
 * makes most text slightly narrower. Characters the fonts lack count as a full
 * em, the width of most fallback glyphs such as Chinese characters and emoji.
 */
export const textMeasurer: TextMeasurer = {
  width(text, style) {
    const font = fontOf(style);
    let units = 0;
    for (const character of text) {
      const width = font.widths.get(character.codePointAt(0) ?? 0);
      if (width !== undefined) units += width;
      else if (!COMBINING_MARK.test(character)) units += font.unitsPerEm;
    }
    return (units / font.unitsPerEm) * style.size;
  },
  ascent(style) {
    const font = fontOf(style);
    return (font.ascent / font.unitsPerEm) * style.size;
  },
  descent(style) {
    const font = fontOf(style);
    return (font.descent / font.unitsPerEm) * style.size;
  },
};
