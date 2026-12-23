import { expect, test } from '@playwright/test';
import { APP_NAME } from '../src/config';

test('the static export shows the app with its own fonts and no outside requests', async ({
  page,
  baseURL,
}) => {
  const problems: string[] = [];
  const outsideRequests: string[] = [];
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type()))
      problems.push(message.text());
  });
  page.on('pageerror', error => problems.push(error.message));
  page.on('request', request => {
    if (!request.url().startsWith(`${baseURL}/`))
      outsideRequests.push(request.url());
  });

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
  expect(problems).toEqual([]);
  expect(outsideRequests).toEqual([]);
});

test('an unknown address shows the not found page', async ({ page }) => {
  const response = await page.goto('/maps/unknown');
  expect(response?.status()).toBe(404);
});
