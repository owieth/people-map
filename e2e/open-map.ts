import { expect, type Page } from '@playwright/test';
import type { MapDocument } from '../src/model';
import { writeProjectFile } from '../src/project-file/format';

export async function openSample(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the sample map' }).click();
  await expect(
    page.getByRole('button', { name: /^Clara Whitfield/ })
  ).toBeVisible();
}

/** Imports a map without its photos. */
export async function openDocument(
  page: Page,
  document: MapDocument
): Promise<void> {
  const file = await writeProjectFile({
    document: {
      ...document,
      people: document.people.map(person => ({
        ...person,
        photoId: undefined,
      })),
    },
    photos: new Map(),
  });
  await page.goto('/');
  const choosing = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import a file' }).click();
  await (
    await choosing
  ).setFiles({
    name: 'example.people-map.json',
    mimeType: 'application/json',
    buffer: Buffer.from(await file.arrayBuffer()),
  });
  await expect(page.locator('[data-person-id]')).toHaveCount(
    document.people.length
  );
}
