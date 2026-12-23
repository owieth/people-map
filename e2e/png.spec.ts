import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import {
  type LayoutResult,
  layoutMap,
  textMeasurer,
  type TextLine,
} from '../src/layout';
import { deriveRelationshipLabels } from '../src/relationships';
import { createSampleMap } from '../src/sample/sample-map';
import { openSample } from './open-map';
import { expect, test } from './test';

const SAMPLE = createSampleMap('sample');
const LAYOUT: LayoutResult = layoutMap({
  document: SAMPLE,
  labels: deriveRelationshipLabels(SAMPLE),
  measurer: textMeasurer,
});

const dialog = (page: Page) =>
  page.getByRole('dialog', { name: 'Print or save as an image' });

async function saveImage(page: Page) {
  await page.getByRole('button', { name: 'Print or image' }).click();
  const downloading = page.waitForEvent('download');
  await dialog(page).getByRole('button', { name: 'Save image' }).click();
  const download = await downloading;
  return {
    name: download.suggestedFilename(),
    content: await readFile(await download.path()),
  };
}

const toDataUrl = (type: string, content: Buffer) =>
  `data:${type};base64,${content.toString('base64')}`;

interface Comparison {
  readonly width: number;
  readonly height: number;
  /** Mean difference per colour channel, by person. */
  readonly photos: Readonly<Record<string, number>>;
  /** Mean difference from the map font and from the font the browser would use without it. */
  readonly texts: readonly {
    readonly text: string;
    readonly right: number;
    readonly wrong: number;
  }[];
}

/** Draws every photo and some text on their own, and compares them with the PNG. */
async function compare(page: Page, png: Buffer): Promise<Comparison> {
  const photos = await Promise.all(
    LAYOUT.cards.flatMap(({ personId, isDeceased, portrait }) => {
      const { photoId, cx, cy, radius } = portrait;
      if (!photoId || isDeceased) return [];
      const file = `${photoId.replace('sample-', '')}.webp`;
      return [
        readFile(join('src/sample/avatars', file)).then(content => ({
          personId,
          url: toDataUrl('image/webp', content),
          cx,
          cy,
          radius,
        })),
      ];
    })
  );
  const lines = LAYOUT.cards.flatMap(card => card.lines);
  const longest = (family: string, weight: number): TextLine =>
    lines
      .filter(({ style }) => style.family === family && style.weight === weight)
      .reduce((best, line) =>
        line.text.length > best.text.length ? line : best
      );
  const texts = [
    longest('serif', 600),
    longest('sans', 400),
    ...LAYOUT.cards.flatMap(({ portrait }) =>
      portrait.photoId ? [] : [portrait.initials]
    ),
  ];
  return page.evaluate(
    async ({ png, photos, texts, pageWidth }) => {
      const load = async (url: string) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
      };
      const createContext = (width: number, height: number) => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) throw new Error('No canvas');
        context.fillStyle = '#fff';
        context.fillRect(0, 0, width, height);
        return context;
      };
      const difference = (
        one: CanvasRenderingContext2D,
        other: CanvasRenderingContext2D
      ) => {
        const { width, height } = one.canvas;
        const [a, b] = [one, other].map(
          context => context.getImageData(0, 0, width, height).data
        );
        let total = 0;
        for (let index = 0; index < a.length; index += 1)
          total += Math.abs(a[index] - b[index]);
        return total / (width * height * 3);
      };

      const image = await load(png);
      const scale = image.naturalWidth / pageWidth;
      const cut = (x: number, y: number, width: number, height: number) => {
        const context = createContext(
          Math.round(width * scale),
          Math.round(height * scale)
        );
        context.drawImage(image, -x * scale, -y * scale);
        return context;
      };

      const photoEntries = photos.map(async photo => {
        // The largest square inside the circle.
        const side = photo.radius * 1.2;
        const [x, y] = [photo.cx - side / 2, photo.cy - side / 2];
        const actual = cut(x, y, side, side);
        const expected = createContext(
          actual.canvas.width,
          actual.canvas.height
        );
        const edge = photo.radius > 30 ? 0.5 : 0.3;
        const photoRadius =
          photo.radius - edge * 2 - Math.max(1, photo.radius * 0.06) + edge;
        expected.imageSmoothingQuality = 'high';
        expected.drawImage(
          await load(photo.url),
          (photo.cx - photoRadius - x) * scale,
          (photo.cy - photoRadius - y) * scale,
          2 * photoRadius * scale,
          2 * photoRadius * scale
        );
        return [photo.personId, difference(actual, expected)] as const;
      });

      const textResults = texts.map(async line => {
        const { size, weight, family } = line.style;
        const mapFont = family === 'serif' ? 'mapSerif' : 'mapSans';
        const fallback = family === 'serif' ? 'serif' : 'sans-serif';
        await document.fonts.load(`${weight} 20px ${mapFont}`);
        const width = line.text.length * size;
        const [x, y] = [line.x - width / 2, line.baseline - size];
        const actual = cut(x, y, width, size * 1.3);
        const colors = { serif: '#1f1c19', sans: '#524b43' };
        const draw = (font: string) => {
          const context = createContext(
            actual.canvas.width,
            actual.canvas.height
          );
          context.fillStyle = colors[family];
          context.textAlign = 'center';
          context.font = `${weight} ${size * scale}px ${font}`;
          context.fillText(line.text, (width / 2) * scale, size * scale);
          return context;
        };
        return {
          text: line.text,
          right: difference(actual, draw(mapFont)),
          wrong: difference(actual, draw(fallback)),
        };
      });
      return {
        width: image.naturalWidth,
        height: image.naturalHeight,
        photos: Object.fromEntries(await Promise.all(photoEntries)),
        texts: await Promise.all(textResults),
      };
    },
    {
      png: toDataUrl('image/png', png),
      photos,
      texts,
      pageWidth: LAYOUT.page.width,
    }
  );
}

test('the image has every photo and the map fonts', async ({ page }) => {
  await openSample(page);
  const { name, content } = await saveImage(page);
  // WebKit on Linux replaces the space.
  expect(name).toMatch(/^Clara’s[ _]people\.png$/);
  await expect(dialog(page)).toBeHidden();

  const { width, height, photos, texts } = await compare(page, content);
  // A3 landscape at 300 dots per inch.
  expect([width, height]).toEqual([4961, 3508]);
  expect(Object.keys(photos).length).toBeGreaterThan(20);
  for (const [personId, difference] of Object.entries(photos))
    expect(difference, personId).toBeLessThan(8);
  expect(texts).toHaveLength(3);
  for (const { text, right, wrong } of texts)
    expect(right, text).toBeLessThan(wrong / 2);
});

test('the image waits for photos that a browser draws late', async ({
  page,
}) => {
  // Safari can draw an SVG before the photos inside it are decoded.
  await page.addInitScript(() => {
    const { drawImage } = CanvasRenderingContext2D.prototype;
    let draws = 0;
    CanvasRenderingContext2D.prototype.drawImage = function (
      ...options: unknown[]
    ) {
      const [source] = options;
      const isMap = source instanceof Image && source.naturalWidth > 3000;
      if (isMap) draws += 1;
      if (!isMap || draws > 6) Reflect.apply(drawImage, this, options);
    };
  });
  await openSample(page);
  const { content } = await saveImage(page);
  const { photos } = await compare(page, content);
  for (const [personId, difference] of Object.entries(photos))
    expect(difference, personId).toBeLessThan(8);
});

test('a smaller canvas limit lowers the resolution and says so', async ({
  page,
}) => {
  // Like a browser that draws nothing above 10 million pixels.
  await page.addInitScript(() => {
    const { getImageData } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.getImageData = function (...area) {
      const { width, height } = this.canvas;
      if (width * height > 10_000_000) return new ImageData(1, 1);
      return getImageData.apply(this, area);
    };
  });
  await openSample(page);
  const { content } = await saveImage(page);
  await expect(dialog(page)).toContainText(
    'It has 200 instead of 300 dots per inch'
  );
  expect(content.readUInt32BE(16)).toBe(3307);
});

test('a problem is explained and the next try works', async ({ page }) => {
  await openSample(page);
  await page.evaluate(() => {
    const { toBlob } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.toBlob = callback => callback(null);
    window.addEventListener('repair', () => {
      HTMLCanvasElement.prototype.toBlob = toBlob;
    });
  });
  await page.evaluate(() => {
    // The app reports the cause in the console, which fails other tests.
    console.error = () => {};
  });
  await page.getByRole('button', { name: 'Print or image' }).click();
  await dialog(page).getByRole('button', { name: 'Save image' }).click();
  await expect(dialog(page).getByRole('alert')).toContainText(
    'The image could not be made'
  );
  await page.evaluate(() => window.dispatchEvent(new Event('repair')));
  const downloading = page.waitForEvent('download');
  await dialog(page).getByRole('button', { name: 'Save image' }).click();
  await downloading;
  await expect(dialog(page)).toBeHidden();
});
