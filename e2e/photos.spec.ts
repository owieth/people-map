import { readFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './test';

/**
 * A fictional 400 × 600 photo, red above blue. Its pixels lie on their side, and
 * its metadata holds the orientation, a place, a time and a camera.
 */
const PHOTO = 'e2e/fixtures/gps-and-rotated.jpg';

interface TestFile {
  readonly name: string;
  readonly type: string;
  readonly base64: string;
}

async function photo(name = 'photo.jpg'): Promise<TestFile> {
  return {
    name,
    type: 'image/jpeg',
    base64: await readFile(PHOTO, 'base64'),
  };
}

const file = (name: string, type: string, content: string): TestFile => ({
  name,
  type,
  base64: Buffer.from(content, 'latin1').toString('base64'),
});

/** Pastes at the focused element, as the browser does. */
function paste(
  page: Page,
  files: readonly TestFile[],
  text?: string
): Promise<void> {
  return page.evaluate(
    ([files, text]) => {
      const data = new DataTransfer();
      for (const { name, type, base64 } of files) {
        const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
        data.items.add(new File([bytes], name, { type }));
      }
      if (text !== undefined) data.setData('text/plain', text);
      const target = document.activeElement ?? document.body;
      target.dispatchEvent(
        new ClipboardEvent('paste', {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        })
      );
    },
    [files, text] as const
  );
}

/** What the browser's storage holds, with the colours a viewer would see. */
function readStoredPhotos(page: Page) {
  return page.evaluate(async () => {
    const result = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const database = await result(indexedDB.open('people-map'));
    const photos = await result(
      database.transaction('photos').objectStore('photos').getAll()
    );
    database.close();
    return Promise.all(
      photos.map(async ({ type, bytes }) => {
        const image = await createImageBitmap(new Blob([bytes], { type }));
        const { width, height } = image;
        const canvas = new OffscreenCanvas(width, height);
        const context = canvas.getContext('2d', {
          willReadFrequently: true,
        });
        context?.drawImage(image, 0, 0);
        const colorAt = (y: number) => {
          const [red = 0, , blue = 0] =
            context?.getImageData(width / 2, y, 1, 1).data ?? [];
          return red > blue ? 'red' : 'blue';
        };
        return {
          type,
          width,
          height,
          top: colorAt(5),
          bottom: colorAt(height - 5),
          bytes: [...new Uint8Array(bytes)],
        };
      })
    );
  });
}

/** Everything in a JPEG before its pixels. WebKit adds the size and colour space. */
function readMetadata(bytes: Uint8Array | readonly number[]): string {
  const text = Buffer.from(bytes).toString('latin1');
  return text.slice(0, text.indexOf('\xff\xda'));
}

/** The number of the Exif entry for the place, in both byte orders. */
const GPS_TAG = /\x88\x25|\x25\x88/;

const dialog = (page: Page) => page.getByRole('dialog');
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });
const redo = (page: Page) => page.getByRole('button', { name: 'Redo' });
const map = (page: Page) => page.getByRole('main', { name: 'Map' });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Who is in the middle?').fill('Robin');
  await page.keyboard.press('Enter');
  await expect(map(page)).toBeFocused();
});

test('a photo is stored upright and without its metadata', async ({ page }) => {
  const original = readMetadata(await readFile(PHOTO));
  expect(original).toMatch(GPS_TAG);
  expect(original).toContain('SecretCamera');
  expect(original).toContain('2020:01:02');

  await paste(page, [await photo()]);
  await expect(page.getByLabel('Name')).toBeFocused();
  await expect(page.getByLabel('Position of the photo')).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .exclude('[data-base-ui-focus-guard]')
    .analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
  await page.keyboard.type('Alex Example');
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeHidden();
  await expect(card(page, 'Alex Example')).toBeVisible();

  const [stored, ...others] = await readStoredPhotos(page);
  expect(others).toEqual([]);
  expect(stored).toMatchObject({
    type: 'image/jpeg',
    width: 400,
    height: 400,
    top: 'red',
    bottom: 'blue',
  });
  const metadata = readMetadata(stored?.bytes ?? []);
  expect(metadata).toContain('JFIF');
  expect(metadata).not.toMatch(GPS_TAG);
  const everything = Buffer.from(stored?.bytes ?? []).toString('latin1');
  expect(everything).not.toContain('SecretCamera');
  expect(everything).not.toContain('2020:01:02');
});

test('the crop follows the keyboard, the pointer and the zoom', async ({
  page,
}) => {
  await paste(page, [await photo()]);
  await page.getByLabel('Name').fill('Alex Example');
  const position = page.getByLabel('Position of the photo');
  await position.focus();
  for (let count = 0; count < 20; count++) await page.keyboard.press('ArrowUp');
  await page.getByRole('slider', { name: 'Zoom' }).focus();
  for (let count = 0; count < 10; count++)
    await page.keyboard.press('ArrowRight');

  const box = await position.boundingBox();
  if (!box) throw new Error('The photo is not on the page.');
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 1000, { steps: 4 });
  await page.mouse.up();

  await page.getByRole('button', { name: 'Add person' }).click();
  await expect(dialog(page)).toBeHidden();
  expect(await readStoredPhotos(page)).toMatchObject([
    { width: 200, height: 200, top: 'blue', bottom: 'blue' },
  ]);
});

test('several photos become people one by one', async ({ page }) => {
  await paste(page, [
    await photo('one.jpg'),
    file('two.heic', '', '\0\0\0\x18ftypheic\0\0\0\0'),
    await photo('three.jpg'),
    await photo('four.jpg'),
  ]);
  await expect(dialog(page)).toContainText('photo 1 of 4');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Enter a name first.')).toBeVisible();
  await page.keyboard.type('Alex Example');
  await page.keyboard.press('Enter');

  await expect(dialog(page)).toContainText('photo 2 of 4');
  await expect(dialog(page)).toContainText('two.heic');
  await expect(page.getByRole('alert')).toContainText('cannot read HEIC');
  await expect(page.getByRole('button', { name: 'Skip' })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(dialog(page)).toContainText('photo 3 of 4');
  await expect(page.getByLabel('Name')).toBeFocused();
  await page.keyboard.type('Kim Example');
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toContainText('photo 4 of 4');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();

  await expect(card(page, 'Kim Example')).toBeVisible();
  await undo(page).click();
  await expect(card(page, 'Kim Example')).toBeHidden();
  await expect(card(page, 'Alex Example')).toBeVisible();
  await undo(page).click();
  await expect(card(page, 'Alex Example')).toBeHidden();
  await redo(page).click();
  await expect(card(page, 'Alex Example')).toBeVisible();
});

/** One bit per pixel, so 256 megapixels fit into a small file. */
function hugePng(): TestFile {
  const side = 16_000;
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    length.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(side, 0);
  header.writeUInt32BE(side, 4);
  header[8] = 1;
  const content = Buffer.concat([
    Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc((side / 8 + 1) * side))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return file('huge.png', 'image/png', content.toString('latin1'));
}

test('a photo with too many pixels is refused', async ({ page }) => {
  await paste(page, [hugePng()]);
  await expect(page.getByRole('alert')).toContainText('250 megapixels', {
    timeout: 20_000,
  });
});

test('closing the dialog returns the focus', async ({ page }) => {
  const title = page.getByLabel('Map title');
  await title.focus();
  await paste(page, [await photo()]);
  await expect(page.getByLabel('Name')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(title).toBeFocused();

  await map(page).focus();
  await paste(page, [await photo()]);
  await page.getByLabel('Name').fill('Alex Example');
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeHidden();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Alex Example' })
  ).toBeFocused();
});

test('a photo is picked, replaced and removed in the panel', async ({
  page,
}) => {
  const panel = page.getByRole('complementary', { name: 'Details' });
  const shown = panel.getByRole('img', { name: 'Robin' });
  const pick = async (label: string) => {
    const choosing = page.waitForEvent('filechooser');
    await panel.getByRole('button', { name: label }).press('Enter');
    await (await choosing).setFiles(PHOTO);
    await page.getByRole('button', { name: 'Use photo' }).click();
    await expect(dialog(page)).toBeHidden();
  };
  await card(page, 'Robin').click();
  await pick('Add photo');
  await expect(shown).toHaveJSProperty('naturalWidth', 400);
  const first = await shown.getAttribute('src');
  await expect(
    panel.getByRole('button', { name: 'Change photo' })
  ).toBeFocused();

  await pick('Change photo');
  await expect(shown).not.toHaveAttribute('src', first ?? '');
  await undo(page).click();
  await expect(shown).toHaveAttribute('src', first ?? '');

  await panel.getByRole('button', { name: 'Remove photo' }).click();
  await expect(shown).toHaveCount(0);
  await expect(photoOn(page, 'Robin')).toHaveCount(0);
  await undo(page).click();
  await expect(shown).toHaveJSProperty('naturalWidth', 400);
  await expect(photoOn(page, 'Robin')).toHaveCount(1);
});

test('a pasted photo goes to the selected person', async ({ page }) => {
  await card(page, 'Robin').click();
  await paste(page, [await photo()]);
  await page.getByRole('button', { name: 'Use photo' }).click();
  await expect(photoOn(page, 'Robin')).toHaveCount(1);
});

test('a photo that cannot be stored stays in the dialog', async ({ page }) => {
  await page.evaluate(() => {
    const { add } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.add = () => {
      IDBObjectStore.prototype.add = add;
      throw new DOMException('Full', 'QuotaExceededError');
    };
  });
  await paste(page, [await photo()]);
  await page.getByLabel('Name').fill('Alex Example');
  await page.keyboard.press('Enter');
  await expect(dialog(page).getByRole('alert')).toContainText('was not saved');
  await expect(card(page, 'Alex Example')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add person' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(card(page, 'Alex Example')).toHaveCount(1);
});

test('leaving while a photo is being made still saves it', async ({ page }) => {
  await page.evaluate(() => {
    const { toBlob } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.toBlob = function (...options) {
      setTimeout(() => toBlob.apply(this, options), 500);
    };
  });
  await paste(page, [await photo()]);
  await page.getByLabel('Name').fill('Alex Example');
  await page.keyboard.press('Enter');
  await page.goBack();
  await page.getByRole('link', { name: 'Robin’s map' }).click();
  await expect(photoOn(page, 'Alex Example')).toHaveCount(1);
});

test('files that are no photos are explained', async ({ page }) => {
  const problems = [
    [file('cut.jpg', 'image/jpeg', '\xff\xd8\xff\xe0'), 'is damaged'],
    [
      file(
        'drawing.svg',
        'image/svg+xml',
        '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'
      ),
      'not a photo',
    ],
    [file('letter.pdf', 'application/pdf', '%PDF-1.7'), 'not a photo'],
  ] as const;
  for (const [broken, text] of problems) {
    await paste(page, [broken]);
    await expect(page.getByRole('alert')).toContainText(text);
    await expect(page.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeHidden();
  }
  await expect(undo(page)).toBeDisabled();
});

test('pasting text into a field still works', async ({ page, browserName }) => {
  test.skip(
    browserName === 'webkit' && process.platform === 'darwin',
    'Cmd+V does nothing in this WebKit, on any page.'
  );
  const title = page.getByLabel('Map title');
  await title.fill('Family');
  await title.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('End');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(title).toHaveValue('FamilyFamily');
});

test('text copied together with a picture of it stays text', async ({
  page,
}) => {
  await page.getByLabel('Map title').focus();
  await paste(page, [await photo()], 'Family');
  await expect(dialog(page)).toBeHidden();
});

test('a file dropped beside the map does not replace the app', async ({
  page,
}) => {
  const isDropHandled = (selector: string) =>
    page.evaluate(selector => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(['x'], 'x.jpg', { type: 'image/jpeg' }));
      const target = document.querySelector(selector) ?? document.body;
      return ['dragover', 'drop'].map(
        type =>
          !target.dispatchEvent(
            new DragEvent(type, {
              dataTransfer,
              bubbles: true,
              cancelable: true,
            })
          )
      );
    }, selector);
  expect(await isDropHandled('header')).toEqual([true, true]);
  await paste(page, [await photo()]);
  await expect(dialog(page)).toBeVisible();
  expect(await isDropHandled('[role=dialog]')).toEqual([true, true]);
  await page.goto('/');
  await expect(page.getByLabel('Who is in the middle?')).toBeVisible();
  expect(await isDropHandled('body')).toEqual([true, true]);
});

const card = (page: Page, name: string) =>
  map(page).getByRole('button', { name: new RegExp(`^${name}`) });

/** The label belongs to the card's surface, and the photo lies on top of it. */
const photoOn = (page: Page, name: string) =>
  map(page)
    .locator('[data-person-id]')
    .filter({ has: page.getByRole('button', { name: new RegExp(`^${name}`) }) })
    .locator('image');

/** Drops files at a point of the page, as from a folder window. */
async function drop(
  page: Page,
  files: readonly TestFile[],
  point: { readonly x: number; readonly y: number }
): Promise<void> {
  await page.evaluate(
    ([files, { x, y }]) => {
      const dataTransfer = new DataTransfer();
      for (const { name, type, base64 } of files) {
        const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
        dataTransfer.items.add(new File([bytes], name, { type }));
      }
      const target = document.elementFromPoint(x, y) ?? document.body;
      for (const type of ['dragenter', 'dragover', 'drop'])
        target.dispatchEvent(
          new DragEvent(type, {
            dataTransfer,
            clientX: x,
            clientY: y,
            bubbles: true,
            cancelable: true,
          })
        );
    },
    [files, point] as const
  );
}

async function middleOf(page: Page, name: string) {
  const box = await card(page, name).boundingBox();
  if (!box) throw new Error('The card is not on the page.');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Where the map shows no card. */
async function emptySpace(page: Page) {
  const box = await map(page).boundingBox();
  if (!box) throw new Error('The map is not on the page.');
  return { x: box.x + 30, y: box.y + 30 };
}

test('a photo dropped on a card belongs to that person', async ({ page }) => {
  const images = photoOn(page, 'Robin');
  await expect(images).toHaveCount(0);
  await drop(
    page,
    [await photo(), await photo('second.jpg')],
    await middleOf(page, 'Robin')
  );
  await expect(
    page.getByRole('dialog', { name: 'Photo of Robin' })
  ).toContainText('only the first file is used');
  await expect(page.getByLabel('Name')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Use photo' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeHidden();
  await expect(images).toHaveCount(1);
  const first = await images.getAttribute('href');

  await drop(page, [await photo()], await middleOf(page, 'Robin'));
  await page.getByRole('button', { name: 'Use photo' }).click();
  await expect(images).not.toHaveAttribute('href', first ?? '');
  await undo(page).click();
  await expect(images).toHaveAttribute('href', first ?? '');
  await undo(page).click();
  await expect(images).toHaveCount(0);
});

test('photos dropped on empty space become new people', async ({ page }) => {
  await drop(
    page,
    [await photo('one.jpg'), await photo('two.jpg')],
    await emptySpace(page)
  );
  await expect(dialog(page)).toContainText('photo 1 of 2');
  await page.getByLabel('Name').fill('Alex Example');
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toContainText('photo 2 of 2');
  await page.getByLabel('Name').fill('Kim Example');
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeHidden();
  await expect(photoOn(page, 'Alex Example')).toHaveCount(1);
  await expect(photoOn(page, 'Kim Example')).toHaveCount(1);
  expect(await readStoredPhotos(page)).toHaveLength(2);
});

test('the whole crop dialog fits a phone on its side', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await paste(page, [await photo('one.jpg'), await photo('two.jpg')]);
  await expect(page.getByLabel('Position of the photo')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Enter a name first.')).toBeVisible();
  for (const part of [
    page.getByLabel('Position of the photo'),
    page.getByLabel('Name'),
    ...['Cancel', 'Skip', 'Add person'].map(name =>
      dialog(page).getByRole('button', { name })
    ),
  ])
    await expect(part).toBeInViewport({ ratio: 1 });
});
