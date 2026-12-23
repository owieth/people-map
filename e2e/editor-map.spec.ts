import type { Page } from '@playwright/test';
import { expect, test } from './test';

const card = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}`) });

async function boxOf(page: Page, name: string) {
  const box = await card(page, name).boundingBox();
  if (!box) throw new Error(`${name} is not on screen`);
  return box;
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the sample map' }).click();
  await expect(card(page, 'Clara Whitfield')).toBeVisible();
});

test('the map shows labels and photos, and a click selects a person', async ({
  page,
}) => {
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

test('zoom and position stay while the map is edited', async ({ page }) => {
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
