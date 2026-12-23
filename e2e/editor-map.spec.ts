import type { Page } from '@playwright/test';
import { writeProjectFile } from '../src/project-file/format';
import { FIXTURES } from '../src/sample/fixtures';
import { expect, test } from './test';

const card = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}`) });

async function boxOf(page: Page, name: string) {
  const box = await card(page, name).boundingBox();
  if (!box) throw new Error(`${name} is not on screen`);
  return box;
}

async function openSample(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the sample map' }).click();
  await expect(card(page, 'Clara Whitfield')).toBeVisible();
}

async function openSixtyPeople(page: Page): Promise<void> {
  const file = await writeProjectFile({
    document: {
      ...FIXTURES.sixtyPeople,
      page: {
        ...FIXTURES.sixtyPeople.page,
        paper: 'a4',
        orientation: 'portrait',
      },
      people: FIXTURES.sixtyPeople.people.map(person => ({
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
    name: 'sixty.people-map.json',
    mimeType: 'application/json',
    buffer: Buffer.from(await file.arrayBuffer()),
  });
  await expect(page.locator('[data-person-id]')).toHaveCount(60);
}

test('the map shows labels and photos, and a click selects a person', async ({
  page,
}) => {
  await openSample(page);
  await expect(card(page, 'Susan Lanyon, Mother')).toBeVisible();
  const photos = page.locator('#map image');
  expect(await photos.count()).toBeGreaterThan(20);
  await expect(photos.first()).toHaveAttribute('href', /^blob:/);

  const clara = card(page, 'Clara Whitfield');
  await clara.click();
  await expect(clara).toHaveAttribute('aria-pressed', 'true');
  await clara.press('ArrowRight');
  await card(page, 'Lucy Redfern').press('Enter');
  await expect(clara).toHaveAttribute('aria-pressed', 'false');
});

test('typing a title moves nothing on the map', async ({ page }) => {
  await openSample(page);
  await card(page, 'Clara Whitfield').press('+');
  await page.keyboard.press('+');
  await page.keyboard.press('ArrowLeft');
  const before = await boxOf(page, 'Clara Whitfield');
  await page.getByLabel('Map title').fill('Family');
  await page.getByLabel('Map title').blur();
  await expect(page.getByRole('group', { name: 'Family' })).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('group', { name: 'Family' })).toBeHidden();
  expect(await boxOf(page, 'Clara Whitfield')).toEqual(before);
});

test('a crowded page is explained, and the message can be dismissed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSixtyPeople(page);
  const notice = page.getByRole('status').filter({ hasText: 'the page' });
  await expect(notice).toBeInViewport({ ratio: 0.99 });
  await notice.getByRole('button', { name: 'Dismiss' }).click();
  await expect(notice).toBeHidden();
  await expect(page.getByRole('main', { name: 'Map' })).toBeFocused();
});
