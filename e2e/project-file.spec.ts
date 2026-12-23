import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { writeProjectFile } from '../src/project-file/format';
import { createSampleMap } from '../src/sample/sample-map';
import { expect, test } from './test';

const SAMPLE = createSampleMap('sample');

async function sampleFile(): Promise<Buffer> {
  const photos = SAMPLE.people.flatMap(({ photoId }) => photoId ?? []);
  const entries = photos.map(async id => {
    const name = `${id.replace('sample-', '')}.webp`;
    const bytes = await readFile(join('src/sample/avatars', name));
    return [
      id,
      new Blob([new Uint8Array(bytes)], { type: 'image/webp' }),
    ] as const;
  });
  const file = await writeProjectFile({
    document: SAMPLE,
    photos: new Map(await Promise.all(entries)),
  });
  return Buffer.from(await file.arrayBuffer());
}

async function chooseFile(page: Page, content: Buffer): Promise<void> {
  const choosing = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import a file' }).click();
  await (
    await choosing
  ).setFiles({
    name: 'family.people-map.json',
    mimeType: 'application/json',
    buffer: content,
  });
}

test('a file is imported as a new map each time', async ({ page }) => {
  const file = await sampleFile();
  for (let count = 0; count < 2; count++) {
    await page.goto('/');
    await chooseFile(page, file);
    await expect(page).toHaveURL(/\/\?map=[\w-]+$/);
    await expect(page.getByText('Clara’s people')).toBeVisible();
  }
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Clara’s people' })).toHaveCount(
    2
  );
});

test('a damaged file is explained, stores nothing, and can be chosen again', async ({
  page,
}) => {
  const file = await sampleFile();
  await page.goto('/');
  for (let count = 0; count < 2; count++) {
    await chooseFile(page, file.subarray(0, file.length / 2));
    await expect(
      page.getByRole('alert').filter({ hasText: 'Nothing was imported' })
    ).toBeVisible();
  }
  await page.reload();
  await expect(page.getByText('No maps yet.')).toBeVisible();
  await chooseFile(page, file);
  await expect(page).toHaveURL(/\/\?map=[\w-]+$/);
});

test('a photo with a good header and broken content is rejected', async ({
  page,
}) => {
  const content = JSON.parse((await sampleFile()).toString());
  const photo = Buffer.from(content.photos[0].data, 'base64');
  content.photos[0].data = photo.fill(0, 40).toString('base64');
  await page.goto('/');
  await chooseFile(page, Buffer.from(JSON.stringify(content)));
  await expect(page.getByText('This file is damaged.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('No maps yet.')).toBeVisible();
});

const saveToFile = (page: Page) =>
  page.getByRole('button', { name: 'Save to file' });

/** The stored map without its id, and every photo byte. */
function readStoredMap(page: Page) {
  return page.evaluate(async () => {
    const result = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const database = await result(indexedDB.open('people-map'));
    const all = (name: string) =>
      result(database.transaction(name).objectStore(name).getAll());
    const [maps, photos] = [await all('maps'), await all('photos')];
    database.close();
    return {
      maps: maps.map(({ document }) => ({
        ...document,
        id: null,
        revision: null,
      })),
      photos: photos.map(({ photoId, type, bytes }) => ({
        photoId,
        type,
        bytes: [...new Uint8Array(bytes)].join(),
      })),
    };
  });
}

test('saving to a file, deleting everything and importing restores the map', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the sample map' }).click();
  const title = page.getByLabel('Map title');
  await title.fill('Clara / everyone');
  await expect(page.getByText('Not in a file yet')).toBeVisible();

  await saveToFile(page).click();
  const dialog = page.getByRole('dialog', { name: 'Save this map to a file' });
  await expect(dialog).toContainText('details and photos of other people');
  const { violations } = await new AxeBuilder({ page })
    .exclude('[data-base-ui-focus-guard]')
    .analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
  const downloading = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Save file' }).click();
  const download = await downloading;
  // WebKit on Linux replaces the space.
  expect(download.suggestedFilename()).toMatch(
    /^Clara[ _]everyone\.people-map\.json$/
  );
  await expect(dialog).toBeHidden();
  await expect(saveToFile(page)).toBeFocused();
  await expect(page.getByText(/^In a file since/)).toBeVisible();
  const saved = await readStoredMap(page);
  expect(saved.photos).toHaveLength(24);

  await page.goto('/');
  await page.getByRole('button', { name: 'Delete all local data' }).click();
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await expect(page.getByText('No maps yet.')).toBeVisible();
  expect(await readStoredMap(page)).toEqual({ maps: [], photos: [] });

  await chooseFile(page, await readFile(await download.path()));
  await expect(title).toHaveValue('Clara / everyone');
  await expect(page.getByText(/^In a file since/)).toBeVisible();
  expect(await readStoredMap(page)).toEqual(saved);

  await title.fill('Clara and everyone');
  await expect(page.getByText(/^Changed since the file of/)).toBeVisible();
});

test('a file can be made when the browser has no space left', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the sample map' }).click();
  const title = page.getByLabel('Map title');
  await expect(title).toBeVisible();
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('Full', 'QuotaExceededError');
    };
  });
  await title.fill('Not stored');
  await saveToFile(page).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save file' }).click();
  const file = await readFile(await (await downloading).path(), 'utf8');
  expect(JSON.parse(file).map.title).toBe('Not stored');
  expect(JSON.parse(file).photos).toHaveLength(24);
  await expect(
    page.getByRole('dialog').getByText('still not saved in this browser')
  ).toBeVisible();
});

test('a file without all photos does not count as a backup', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the sample map' }).click();
  await expect(page.getByLabel('Map title')).toBeVisible();
  await page.evaluate(() => {
    IDBObjectStore.prototype.getAll = () => {
      throw new DOMException('Broken', 'UnknownError');
    };
  });
  await saveToFile(page).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save file' }).click();
  await downloading;
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('24 photos are missing from it')).toBeVisible();
  await expect(dialog.getByText('Not in a file yet.')).toBeVisible();
});
