import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { create } from 'fontkit';
import { describe, expect, it } from 'vitest';
import { createFontMetricsSource } from '../../scripts/generate-font-metrics.mjs';
import { textMeasurer } from './text-measurer';
import type { TextStyle } from './types';

const FONTS: readonly [TextStyle, string][] = [
  [{ family: 'sans', weight: 400, size: 10 }, 'SourceSans3-Regular.ttf.woff2'],
  [{ family: 'sans', weight: 600, size: 10 }, 'SourceSans3-Semibold.ttf.woff2'],
  [
    { family: 'serif', weight: 600, size: 10 },
    'SourceSerif4SmText-Semibold.ttf.woff2',
  ],
];

const SAMPLES = [
  'Margaret Hale',
  'Zoë Ångström-Łukasz',
  'AVATAR Tavola',
  'William Fjord',
  'Primary school teacher',
  '“Bee”, 14 March 1980',
  'Νίκος Борис',
];

function pathOf(path: string): string {
  return fileURLToPath(new URL(path, import.meta.url));
}

describe('textMeasurer', () => {
  it('uses metrics that match the self-hosted fonts', () => {
    const stored = readFileSync(pathOf('./font-metrics.ts'), 'utf8');
    expect(stored).toBe(createFontMetricsSource());
  });

  it.each(FONTS)('never underestimates shaped text in %o', (style, file) => {
    const font = create(readFileSync(pathOf(`../app/fonts/${file}`)));
    if (!('layout' in font)) throw new Error('Expected a single font.');
    for (const text of SAMPLES) {
      const shaped = (font.layout(text).advanceWidth / 1000) * style.size;
      const measured = textMeasurer.width(text, style);
      expect(measured).toBeGreaterThanOrEqual(shaped * 0.995);
      expect(measured).toBeLessThanOrEqual(shaped * 1.09);
    }
  });

  it('measures characters the fonts do not have', () => {
    const style = { family: 'serif', weight: 600, size: 10 } as const;
    expect(textMeasurer.width('李', style)).toBe(10);
    expect(textMeasurer.width('e\u0301\u200d', style)).toBeCloseTo(
      textMeasurer.width('e', style)
    );
  });
});
