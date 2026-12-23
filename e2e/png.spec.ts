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
import { createRandomMap } from '../src/layout/testing';
import { openDocument, openSample } from './open-map';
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
          // Like the map: large and scaled down, because Chromium on Linux
          // rounds the widths of small letters.
          context.font = `${weight} ${size * 10}px ${font}`;
          context.scale(scale / 10, scale / 10);
          context.fillText(line.text, width * 5, size * 10);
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
  // 300 dots per inch, for programs that place it at its true size.
  expect(content.readUInt32BE(content.indexOf('pHYs') + 4)).toBe(11811);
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

/** Hands the first draws of the map to `draw`, or skips them without it. */
async function changeFirstDraws(page: Page, change: 'skip' | 'no fonts') {
  await page.addInitScript(change => {
    const plain = new Map<string, HTMLImageElement>();
    const { createObjectURL } = URL;
    URL.createObjectURL = content => {
      const url = createObjectURL(content);
      if (content instanceof Blob && content.type === 'image/svg+xml')
        void content.text().then(svg => {
          const image = new Image();
          image.src = createObjectURL(
            new Blob([svg.replace(/@font-face\{[^}]*\}/g, '')], {
              type: 'image/svg+xml',
            })
          );
          plain.set(url, image);
        });
      return url;
    };
    const { drawImage } = CanvasRenderingContext2D.prototype;
    let draws = 0;
    CanvasRenderingContext2D.prototype.drawImage = function (
      ...options: unknown[]
    ) {
      const [source, ...area] = options;
      const isMap = source instanceof Image && source.naturalWidth > 3000;
      if (isMap) draws += 1;
      if (!isMap || draws > 6) return Reflect.apply(drawImage, this, options);
      const image = plain.get(source.src);
      if (change === 'no fonts' && image?.complete)
        Reflect.apply(drawImage, this, [image, ...area]);
    };
  }, change);
}

for (const change of ['skip', 'no fonts'] as const)
  test(`the image waits when the browser draws too early (${change})`, async ({
    page,
  }) => {
    await changeFirstDraws(page, change);
    await openSample(page);
    const { content } = await saveImage(page);
    await expect(dialog(page)).toBeHidden();
    const { photos, texts } = await compare(page, content);
    for (const [personId, difference] of Object.entries(photos))
      expect(difference, personId).toBeLessThan(8);
    for (const { text, right, wrong } of texts)
      expect(right, text).toBeLessThan(wrong / 2);
  });

test('a browser that blurs what it reads still makes the image', async ({
  page,
}) => {
  // Safari does this in private windows, against fingerprinting.
  await page.addInitScript(() => {
    const { getImageData } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.getImageData = function (...area) {
      const image = getImageData.apply(this, area);
      image.data.forEach((value, index) => {
        if (index % 4 < 3) image.data[index] = Math.max(0, value - 3);
      });
      return image;
    };
  });
  await openSample(page);
  const { content } = await saveImage(page);
  await expect(dialog(page)).toBeHidden();
  expect(content.readUInt32BE(16)).toBe(4961);
});

test('a photo that cannot be read is reported', async ({ page }) => {
  await openSample(page);
  await page.evaluate(() => {
    const { decode } = HTMLImageElement.prototype;
    let count = 0;
    HTMLImageElement.prototype.decode = function () {
      count += 1;
      return count === 1 ? Promise.reject(new Error('No')) : decode.call(this);
    };
  });
  await saveImage(page);
  await expect(dialog(page)).toContainText('One photo is missing from it');
});

test('a map that is too large, with odd characters, stays inside the margins', async ({
  page,
}) => {
  const map = createRandomMap(8, {
    paper: 'a4',
    orientation: 'portrait',
    visibleDetails: [],
  });
  await openDocument(page, {
    ...map,
    people: map.people.map(person => ({
      ...person,
      name: `${person.name}\u0001 <&>`,
    })),
  });
  const { content } = await saveImage(page);
  const ink = await page.evaluate(
    async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      const { naturalWidth: width, naturalHeight: height } = image;
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context?.drawImage(image, 0, 0);
      const count = (x: number, y: number, w: number, h: number) =>
        context
          ?.getImageData(x, y, w, h)
          .data.filter((value, index) => index % 4 === 0 && value < 250).length;
      // A little less than 10 mm.
      const margin = Math.floor((9.5 / 210) * width);
      return {
        map: count(margin, margin, width - 2 * margin, height - 2 * margin),
        margins: [
          count(0, 0, width, margin),
          count(0, height - margin, width, margin),
          count(0, 0, margin, height),
          count(width - margin, 0, margin, height),
        ],
      };
    },
    toDataUrl('image/png', content)
  );
  expect(ink.map).toBeGreaterThan(10_000);
  expect(ink.margins).toEqual([0, 0, 0, 0]);
});

test('leaving the map stops the download', async ({ page }) => {
  await openSample(page);
  await page.evaluate(() => {
    const { toBlob } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.toBlob = function (...options) {
      window.addEventListener('finish', () => toBlob.apply(this, options));
      document.documentElement.dataset.waiting = '';
    };
  });
  let downloads = 0;
  page.on('download', () => (downloads += 1));
  await page.getByRole('button', { name: 'Print or image' }).click();
  await dialog(page).getByRole('button', { name: 'Save image' }).click();
  await expect(page.locator('html[data-waiting]')).toBeAttached();
  await page.goBack();
  await expect(
    page.getByRole('button', { name: 'Open the sample map' })
  ).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('finish')));
  await page.waitForTimeout(1000);
  expect(downloads).toBe(0);
});

test('a map that does not draw at full size is drawn smaller', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const { drawImage } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.drawImage = function (
      ...options: unknown[]
    ) {
      const [source] = options;
      if (!(source instanceof Image && source.naturalWidth > 4500))
        Reflect.apply(drawImage, this, options);
    };
  });
  await openSample(page);
  const { content } = await saveImage(page);
  await expect(dialog(page)).toContainText('It has 250 instead of 300');
  await expect(dialog(page)).not.toContainText('missing');
  expect(content.readUInt32BE(16)).toBe(4134);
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

test('a group without people is neither printed nor in the image', async ({
  page,
}) => {
  await openSample(page);
  const before = await saveImage(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Add group' }).click();
  await page.keyboard.type('Choir');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  const group = page.getByRole('group', { name: 'Choir' });
  await expect(group).toBeVisible();

  const after = await saveImage(page);
  expect(after.content.equals(before.content)).toBe(true);
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(page.locator('[data-print-sheet]')).toBeVisible();
  await expect(page.locator('[data-print-sheet]')).not.toContainText('Choir');
  await expect(group).toBeHidden();
});
