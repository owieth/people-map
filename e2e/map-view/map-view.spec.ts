import AxeBuilder from '@axe-core/playwright';
import {
  chromium,
  expect,
  test as base,
  webkit,
  type BrowserType,
  type Page,
} from '@playwright/test';
import { startHarness } from './server';

const test = base.extend<object, { harnessUrl: string }>({
  harnessUrl: [
    async ({}, use) => {
      const harness = await startHarness();
      await use(harness.url);
      await harness.close();
    },
    { scope: 'worker' },
  ],
});

const map = (page: Page) => page.getByRole('group', { name: 'Example map' });
const card = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}`) });

async function openMap(page: Page, url: string) {
  await page.goto(url);
  await expect(page.getByText('Overlay button')).toBeVisible();
}

async function boxOf(page: Page, name: string) {
  const box = await card(page, name).boundingBox();
  if (!box) throw new Error(`${name} is not on screen`);
  return box;
}

async function drop(page: Page, x: number, y: number) {
  await page.evaluate(
    ([clientX, clientY]) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(['x'], 'photo.jpg'));
      const target = document.elementFromPoint(clientX, clientY);
      for (const type of ['dragover', 'drop'])
        target?.dispatchEvent(
          new DragEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX,
            clientY,
            dataTransfer,
          })
        );
    },
    [x, y]
  );
}

test('selects a card by click and by keyboard, and nothing after a drag', async ({
  page,
  harnessUrl,
}) => {
  await openMap(page, harnessUrl);
  await card(page, 'Ruth Hale').click();
  await expect(card(page, 'Ruth Hale')).toHaveAttribute('aria-pressed', 'true');
  await card(page, 'Joan Pike').press('Enter');

  const before = await boxOf(page, 'Robin Hale');
  await page.mouse.move(before.x + 20, before.y + 20);
  await page.mouse.down();
  await page.mouse.move(before.x + 80, before.y + 60, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => {
      const after = await boxOf(page, 'Robin Hale');
      return [after.x - before.x, after.y - before.y].map(Math.round);
    })
    .toEqual([60, 40]);

  await page.mouse.click(5, 5);
  expect(await page.evaluate(() => window.harness.selected)).toEqual([
    'mother',
    'friend',
    null,
  ]);
});

test('zooms around the pointer and back to the whole map', async ({
  page,
  harnessUrl,
}) => {
  await openMap(page, harnessUrl);
  const before = await boxOf(page, 'Robin Hale');
  const overlay = page.getByText('Overlay button');
  const overlayBefore = await overlay.boundingBox();

  await page.mouse.move(before.x, before.y);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -30);
  await page.keyboard.up('Control');
  await expect
    .poll(async () => (await boxOf(page, 'Robin Hale')).width)
    .toBeGreaterThan(before.width * 1.2);
  const zoomed = await boxOf(page, 'Robin Hale');
  expect(Math.abs(zoomed.x - before.x)).toBeLessThan(1.5);
  expect(Math.abs(zoomed.y - before.y)).toBeLessThan(1.5);

  const overlayAfter = await overlay.boundingBox();
  expect(overlayAfter?.width).toBeCloseTo(overlayBefore?.width ?? 0, 0);
  expect(overlayAfter?.x).not.toBeCloseTo(overlayBefore?.x ?? 0, 0);

  await page.getByRole('button', { name: 'Show whole map' }).click();
  await expect
    .poll(async () => (await boxOf(page, 'Robin Hale')).width)
    .toBeCloseTo(before.width, 0);
});

test('zooms by pinching on a touch screen', async ({
  browser,
  browserName,
  harnessUrl,
}) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can simulate a pinch.');
  const page = await browser.newPage({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  await openMap(page, harnessUrl);
  const before = await boxOf(page, 'Robin Hale');
  const client = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', gap?: number) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: gap
        ? [
            { x: 195 - gap, y: 422, id: 1 },
            { x: 195 + gap, y: 422, id: 2 },
          ]
        : [],
    });
  await touch('touchStart', 30);
  for (const gap of [40, 50, 60, 75, 90]) await touch('touchMove', gap);
  await touch('touchEnd');
  await expect
    .poll(async () => (await boxOf(page, 'Robin Hale')).width / before.width)
    .toBeCloseTo(3, 0);
  await page.close();
});

test('brings a card on screen when the keyboard reaches it', async ({
  page,
  harnessUrl,
}) => {
  await openMap(page, harnessUrl);
  await card(page, 'Martin Hale').focus();
  for (let step = 0; step < 6; step++) await page.keyboard.press('+');
  for (let step = 0; step < 20; step++) await page.keyboard.press('ArrowLeft');
  await expect(card(page, 'Ruth Hale')).not.toBeInViewport();

  await card(page, 'Ruth Hale').focus();
  await expect(card(page, 'Ruth Hale')).toBeInViewport({ ratio: 0.99 });
  await expect(page.locator('[data-ring=focused]')).toBeAttached();
});

test('brings an overlay control on screen without moving the view itself', async ({
  page,
  harnessUrl,
}) => {
  await openMap(page, harnessUrl);
  await card(page, 'Martin Hale').focus();
  for (let step = 0; step < 6; step++) await page.keyboard.press('+');
  for (let step = 0; step < 20; step++) await page.keyboard.press('ArrowRight');
  const overlay = page.getByText('Overlay button');
  await expect(overlay).not.toBeInViewport();

  await overlay.focus();
  await expect(overlay).toBeInViewport({ ratio: 0.99 });
  const { x, y } = (await map(page).boundingBox()) ?? {};
  expect([x, y]).toEqual([0, 0]);
});

test('still fits the map after a resize when the keyboard only visited cards', async ({
  page,
  harnessUrl,
}) => {
  await openMap(page, harnessUrl);
  const { width } = await boxOf(page, 'Robin Hale');
  await card(page, 'Robin Hale').focus();
  await page.setViewportSize({ width: 640, height: 720 });
  // The page was limited by its height before, and now by its width.
  await expect
    .poll(async () => (await boxOf(page, 'Robin Hale')).width / width)
    .toBeCloseTo(0.63, 2);
});

test('keeps the selected card on screen when the view gets smaller', async ({
  page,
  harnessUrl,
}) => {
  await openMap(page, harnessUrl);
  await card(page, 'Robin Hale').click();
  await card(page, 'Robin Hale').press('+');
  const { x, width } = await boxOf(page, 'Robin Hale');
  // As when a panel opens on top of where the card is.
  await page.setViewportSize({ width: Math.round(x + width / 2), height: 720 });
  await expect(card(page, 'Robin Hale')).toBeInViewport({ ratio: 0.99 });
});

test('a new layout keeps the card in view in place', async ({
  page,
  harnessUrl,
}) => {
  await openMap(page, harnessUrl);
  await card(page, 'Robin Hale').press('+');
  const robin = await boxOf(page, 'Robin Hale');
  const joan = await boxOf(page, 'Joan Pike');
  await page.getByText('Move everyone').click();
  await expect
    .poll(async () => (await boxOf(page, 'Joan Pike')).x - joan.x)
    .toBeGreaterThan(50);
  expect((await boxOf(page, 'Robin Hale')).x).toBeCloseTo(robin.x, 0);
});

test('a smaller view leaves the map alone when the selected card is not in it', async ({
  page,
  harnessUrl,
}) => {
  await openMap(page, harnessUrl);
  await card(page, 'Joan Pike').click();
  for (let step = 0; step < 6; step++) await page.keyboard.press('+');
  for (let step = 0; step < 20; step++) await page.keyboard.press('ArrowRight');
  for (let step = 0; step < 30; step++) await page.keyboard.press('ArrowLeft');
  await expect(card(page, 'Joan Pike')).not.toBeInViewport();
  await page.setViewportSize({ width: 1280, height: 660 });
  await expect(card(page, 'Joan Pike')).not.toBeInViewport();
});

test('tells a drop on a card from a drop on empty space', async ({
  page,
  harnessUrl,
}) => {
  await openMap(page, harnessUrl);
  const { x, y, width, height } = await boxOf(page, 'Joan Pike');
  await drop(page, x + width / 2, y + height / 2);
  await drop(page, 5, 5);
  expect(await page.evaluate(() => window.harness.drops)).toEqual([
    { names: ['photo.jpg'], personId: 'friend' },
    { names: ['photo.jpg'], personId: null },
  ]);
});

test('has no accessibility problems', async ({ page, harnessUrl }) => {
  await openMap(page, harnessUrl);
  await expect(
    card(page, 'Martin Hale, Father, deceased, Teacher')
  ).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .include('#root')
    .analyze();
  expect(violations).toEqual([]);
});

for (const name of ['sample', 'longNames', 'otherScripts', 'sixtyPeople']) {
  test(`keeps every text of the ${name} map inside its card`, async ({
    page,
    harnessUrl,
  }) => {
    await page.goto(`${harnessUrl}?map=${name}&still=print`);
    await expect(map(page)).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    const { count, outside } = await map(page).evaluate(svg => {
      const texts = [...svg.querySelectorAll('[data-person-id] text')];
      return {
        count: texts.length,
        outside: texts
          .filter(text => {
            const card = text
              .closest('[data-person-id]')
              ?.querySelector('rect')
              ?.getBoundingClientRect();
            const box = text.getBoundingClientRect();
            return (
              !card ||
              box.x < card.x ||
              box.y < card.y ||
              box.x + box.width > card.x + card.width ||
              box.y + box.height > card.y + card.height
            );
          })
          .map(text => text.textContent),
      };
    });
    expect(count).toBeGreaterThan(0);
    expect(outside).toEqual([]);
  });
}

/**
 * WebKit puts text on whole pixels of the screen and Chromium does not. Drawing
 * large and comparing small makes that shift too small to see.
 */
const STILL_SCALE = 4;

/**
 * Where every text sits, screenshots with and without the text, and each of them
 * with a mistake.
 */
async function drawStill(browserType: BrowserType, url: string) {
  const browser = await browserType.launch();
  try {
    const page = await browser.newPage({ deviceScaleFactor: STILL_SCALE });
    await page.goto(url);
    await expect(map(page)).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
      const images = [...document.querySelectorAll('image')];
      await Promise.all(
        images.map(async ({ href }) => {
          const photo = new Image();
          photo.src = href.baseVal;
          await photo.decode();
        })
      );
    });
    const texts = await map(page).evaluate(svg =>
      [...svg.querySelectorAll('text')].map(text => {
        const { x, width } = text.getBBox();
        const scale = text.transform.baseVal.consolidate()?.matrix.a ?? 1;
        return { text: text.textContent, x: x * scale, width: width * scale };
      })
    );
    const image = await map(page).screenshot();
    await map(page).evaluate(svg => {
      [...svg.querySelectorAll('[data-person-id] text')].at(-1)?.remove();
    });
    const withoutLine = await map(page).screenshot();
    await map(page).evaluate(svg => {
      for (const text of svg.querySelectorAll('text')) text.remove();
    });
    const shapes = await map(page).screenshot();
    await map(page).evaluate(svg => svg.querySelector('path')?.remove());
    return {
      texts,
      image,
      withoutLine,
      shapes,
      withoutConnector: await map(page).screenshot(),
    };
  } finally {
    await browser.close();
  }
}

/**
 * The number of clearly different pixels in the worst small square. Counting per
 * square finds a missing line of text, which hardly matters in the whole picture.
 */
async function compareImages(
  page: Page,
  images: Buffer[],
  /** Out of 255. A smaller difference in colour does not count. */
  tolerance: number
) {
  return page.evaluate(
    async ({ sources, halvings, tolerance }) => {
      const pictures = await Promise.all(
        sources.map(async source => {
          const image = new Image();
          image.src = source;
          await image.decode();
          // Halving is an exact average; shrinking at once would skip pixels.
          let picture: CanvasImageSource = image;
          let width = image.naturalWidth - (image.naturalWidth % 2 ** halvings);
          let height =
            image.naturalHeight - (image.naturalHeight % 2 ** halvings);
          let context: OffscreenCanvasRenderingContext2D | null = null;
          for (let step = 0; step < halvings; step++) {
            const canvas = new OffscreenCanvas(width / 2, height / 2);
            context = canvas.getContext('2d');
            context?.drawImage(
              picture,
              0,
              0,
              width,
              height,
              0,
              0,
              width / 2,
              height / 2
            );
            picture = canvas;
            width /= 2;
            height /= 2;
          }
          if (!context) throw new Error('No canvas');
          return context.getImageData(0, 0, width, height);
        })
      );
      const [first, second] = pictures;
      if (first.width !== second.width || first.height !== second.height)
        return Infinity;
      const SQUARE = 12;
      const counts = new Map<string, number>();
      for (let index = 0; index < first.data.length; index += 4) {
        const distance = Math.max(
          ...[0, 1, 2].map(channel =>
            Math.abs(first.data[index + channel] - second.data[index + channel])
          )
        );
        if (distance <= tolerance) continue;
        const x = (index / 4) % first.width;
        const y = Math.floor(index / 4 / first.width);
        // Overlapping squares, so a difference on a border counts in full.
        for (const left of [0, SQUARE / 2])
          for (const top of [0, SQUARE / 2]) {
            const column = Math.floor((x + left) / SQUARE);
            const row = Math.floor((y + top) / SQUARE);
            const key = [left, top, column, row].join();
            counts.set(key, (counts.get(key) ?? 0) + 1);
          }
      }
      return Math.max(0, ...counts.values());
    },
    {
      sources: images.map(
        image => `data:image/png;base64,${image.toString('base64')}`
      ),
      // Half the size of the page on screen.
      halvings: Math.log2(STILL_SCALE) + 1,
      tolerance,
    }
  );
}

for (const theme of ['screen', 'print']) {
  test(`draws the same sample map for ${theme} in Chromium and WebKit`, async ({
    page,
    browserName,
    harnessUrl,
  }) => {
    // Two browsers and millions of pixels.
    test.slow();
    test.skip(browserName !== 'chromium', 'One run compares both browsers.');
    const url = `${harnessUrl}?map=sample&still=${theme}`;
    const [one, other] = await Promise.all(
      [chromium, webkit].map(browserType => drawStill(browserType, url))
    );

    expect(one.texts.length).toBeGreaterThan(0);
    expect(other.texts.map(({ text }) => text)).toEqual(
      one.texts.map(({ text }) => text)
    );
    one.texts.forEach((text, index) => {
      for (const key of ['x', 'width'] as const)
        expect(
          Math.abs(text[key] - other.texts[index][key]),
          `${key} of "${text.text}"`
        ).toBeLessThan(0.501);
    });
    const compare = (first: Buffer, second: Buffer, tolerance: number) =>
      compareImages(page, [first, second], tolerance);
    // Each browser smooths text a little differently, so it gets more room.
    expect(await compare(one.image, other.image, 48)).toBeLessThan(10);
    expect(await compare(one.shapes, other.shapes, 16)).toBeLessThan(4);
    // Proves that a missing line of text or a missing connector is noticed.
    expect(
      await compare(one.image, other.withoutLine, 48)
    ).toBeGreaterThanOrEqual(10);
    expect(
      await compare(one.shapes, other.withoutConnector, 16)
    ).toBeGreaterThanOrEqual(4);
  });
}
