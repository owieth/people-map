import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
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
