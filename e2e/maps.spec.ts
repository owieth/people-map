import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { createSampleMap } from '../src/sample/sample-map';
import { expect, test } from './test';

const SAMPLE = createSampleMap('sample');
const SAMPLE_PHOTOS = SAMPLE.people.filter(person => person.photoId).length;

const mapLink = (page: Page, title: string) =>
  page.getByRole('link', { name: title, exact: true });

async function createMap(page: Page, name: string): Promise<void> {
  await page.goto('/');
  await page.getByLabel('Who is in the middle?').fill(name);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    `${name}’s map`
  );
  await page.goto('/');
  await expect(mapLink(page, `${name}’s map`)).toBeVisible();
}

function countRecords(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const result = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const database = await result(indexedDB.open('people-map'));
    const counts = await Promise.all(
      [...database.objectStoreNames].map(name =>
        result(database.transaction(name).objectStore(name).count())
      )
    );
    database.close();
    return counts.reduce((sum, count) => sum + count, 0);
  });
}

/** Decodes the stored bytes, so a damaged photo would fail. */
function measureStoredPhotos(page: Page): Promise<number[]> {
  return page.evaluate(async () => {
    const photos = await new Promise<{ type: string; bytes: ArrayBuffer }[]>(
      (resolve, reject) => {
        const opening = indexedDB.open('people-map');
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const database = opening.result;
          const reading = database
            .transaction('photos')
            .objectStore('photos')
            .getAll();
          reading.onerror = () => reject(reading.error);
          reading.onsuccess = () => {
            database.close();
            resolve(reading.result);
          };
        };
      }
    );
    return Promise.all(
      photos.map(async ({ type, bytes }) => {
        const image = await createImageBitmap(new Blob([bytes], { type }));
        return image.width;
      })
    );
  });
}

async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    // Base UI gives these a button role on purpose, for VoiceOver in Safari.
    .exclude('[data-base-ui-focus-guard]')
    .analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
}

test('typing a name and pressing Enter in an empty browser opens a new map', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByLabel('Who is in the middle?')).toBeFocused();
  await page.keyboard.type('Robin');
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(/\/\?map=[\w-]+$/);
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText('Robin’s map');
  await page.reload();
  await expect(heading).toHaveText('Robin’s map');

  await page.getByRole('link', { name: 'All maps' }).click();
  await mapLink(page, 'Robin’s map').click();
  await expect(heading).toHaveText('Robin’s map');
});

test('the sample map opens and survives a reload with its photos', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the sample map' }).click();
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText('Clara’s people');
  expect(await countRecords(page)).toBe(1 + SAMPLE_PHOTOS);
  await page.reload();
  await expect(heading).toHaveText('Clara’s people');
  expect(await countRecords(page)).toBe(1 + SAMPLE_PHOTOS);
  expect(await measureStoredPhotos(page)).toEqual(
    Array<number>(SAMPLE_PHOTOS).fill(512)
  );

  await page.goto('/');
  await expect(page.getByText(`${SAMPLE.people.length} people`)).toBeVisible();
});

test('a slow sample does not get in the way of the next click', async ({
  page,
}) => {
  await createMap(page, 'Robin');
  let answer = () => {};
  const answered = new Promise<void>(resolve => {
    answer = resolve;
  });
  await page.route('**/*.webp', async route => {
    await answered;
    await route.continue().catch(() => undefined);
  });
  await page.getByRole('button', { name: 'Open the sample map' }).click();
  await mapLink(page, 'Robin’s map').click();
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText('Robin’s map');
  const loaded = page.waitForResponse('**/*.webp');
  answer();
  await loaded;
  await page.waitForLoadState('networkidle');
  await expect(heading).toHaveText('Robin’s map');
  expect(await countRecords(page)).toBe(1);
});

test('a full disk is announced and the next try works', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const { add } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.add = () => {
      IDBObjectStore.prototype.add = add;
      throw new DOMException('Full', 'QuotaExceededError');
    };
  });
  const name = page.getByLabel('Who is in the middle?');
  await name.fill('Robin');
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('alert').filter({ hasText: 'no space left' })
  ).toBeVisible();
  await expect(name).not.toHaveAttribute('aria-invalid', 'true');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Robin’s map'
  );
});

test('a failed delete is explained and keeps the map', async ({ page }) => {
  await createMap(page, 'Robin');
  await page.evaluate(() => {
    IDBObjectStore.prototype.delete = () => {
      throw new DOMException('Broken', 'UnknownError');
    };
  });
  await page.getByRole('button', { name: 'Delete Robin’s map' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toHaveAccessibleDescription(/^1 person · Changed/);
  const confirm = dialog.getByRole('button', { name: 'Delete map' });
  await confirm.press('Enter');
  await expect(dialog.getByRole('alert')).toContainText('not letting the app');
  await expect(confirm).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(mapLink(page, 'Robin’s map')).toBeVisible();
});

test('a map needs a name', async ({ page }) => {
  await page.goto('/');
  const name = page.getByLabel('Who is in the middle?');
  await name.fill('  ');
  await page.getByRole('button', { name: 'Create map' }).click();
  await expect(name).toHaveAccessibleDescription('Enter a name first.');
  await expect(name).toBeFocused();
  await name.fill('R');
  await expect(page.getByText('Enter a name first.')).toBeHidden();
  expect(await countRecords(page)).toBe(0);
});

test('a map can be renamed', async ({ page }) => {
  await createMap(page, 'Robin');
  await page.getByRole('button', { name: 'Rename Robin’s map' }).click();
  const title = page.getByLabel('Title');
  await expect(title).toHaveValue('Robin’s map');
  await title.fill('');
  await page.keyboard.press('Enter');
  await expect(title).toHaveAccessibleDescription('Enter a title first.');
  await title.fill('Family and friends');
  await page.keyboard.press('Enter');

  await expect(mapLink(page, 'Family and friends')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Rename Family and friends' })
  ).toBeFocused();
  await page.reload();
  await expect(mapLink(page, 'Family and friends')).toBeVisible();
});

test('deleting a map asks first', async ({ page }) => {
  await createMap(page, 'Robin');
  await createMap(page, 'Alex');
  const trigger = page.getByRole('button', { name: 'Delete Robin’s map' });
  const dialog = page.getByRole('alertdialog', { name: 'Delete Robin’s map?' });

  await trigger.click();
  await expect(dialog).toHaveAccessibleDescription(/cannot be undone/);
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(mapLink(page, 'Robin’s map')).toBeVisible();

  await trigger.click();
  await dialog.getByRole('button', { name: 'Delete map' }).click();
  await expect(mapLink(page, 'Robin’s map')).toBeHidden();
  await expect(mapLink(page, 'Alex’s map')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your maps' })).toBeFocused();
});

test('deleting all local data asks first and leaves nothing', async ({
  page,
}) => {
  await createMap(page, 'Robin');
  await createMap(page, 'Alex');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Delete all local data' }).click();
  const dialog = page.getByRole('alertdialog', {
    name: 'Delete all local data?',
  });
  await expect(dialog).toBeVisible();
  expect(await countRecords(page)).toBe(2);
  await dialog.getByRole('button', { name: 'Delete everything' }).click();
  await expect(page.getByText('No maps yet.')).toBeVisible();
  expect(await countRecords(page)).toBe(0);
});

test('the list follows changes made in another tab', async ({
  page,
  context,
}) => {
  await createMap(page, 'Robin');
  const otherTab = await context.newPage();
  await createMap(otherTab, 'Alex');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(mapLink(page, 'Alex’s map')).toBeVisible();
});

test('an unknown map says so and leads back', async ({ page }) => {
  await page.goto('/?map=unknown');
  await expect(page.getByText('no longer in this browser')).toBeVisible();
  await page.getByRole('link', { name: 'All maps' }).click();
  await expect(page.getByLabel('Who is in the middle?')).toBeVisible();
});
