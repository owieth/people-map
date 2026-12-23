import { test as plainTest } from '@playwright/test';
import { APP_NAME } from '../src/config';
import { expect, test } from './test';

test('the static export shows the app with its own fonts', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });

  await expect(page).toHaveTitle(APP_NAME);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME);
  const loadedFonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts]
      .filter(font => font.status === 'loaded')
      .map(font => font.family.replaceAll('"', ''));
  });
  expect(loadedFonts).toContain('mapSans');
  expect(loadedFonts).toContain('mapSerif');
});

plainTest('an unknown address shows the not found page', async ({ page }) => {
  const response = await page.goto('/maps/unknown');
  expect(response?.status()).toBe(404);
});
