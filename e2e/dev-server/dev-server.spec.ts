import { openSample } from '../open-map';
import { expect, test } from '../test';

test('`pnpm dev` is enough to make and keep a map', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Who is in the middle?').fill('Robin');
  await page.getByRole('button', { name: 'Create map' }).click();
  await page.getByRole('button', { name: 'Add sibling of Robin' }).click();
  await page.keyboard.type('Alex');
  await page.keyboard.press('Enter');
  const sibling = page.getByRole('button', { name: 'Alex, Sibling' });
  await expect(sibling).toBeVisible();
  await expect(page.getByTestId('save-state')).toHaveText('Saved');

  await page.reload();
  await expect(sibling).toBeVisible();
});

test('`pnpm dev` shows the sample with its photos', async ({ page }) => {
  await openSample(page);
  await expect(page.locator('#map [data-person-id] image')).toHaveCount(24);
});
