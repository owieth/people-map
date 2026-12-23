import type { Page } from '@playwright/test';
import { expect, test } from './test';

const title = (page: Page) => page.getByLabel('Map title');
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const saveState = (page: Page) => page.getByTestId('save-state');
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });
const redo = (page: Page) => page.getByRole('button', { name: 'Redo' });
const mapLink = (page: Page, name: string) =>
  page.getByRole('link', { name, exact: true });

async function typeTitle(page: Page, text: string): Promise<void> {
  await title(page).press('ControlOrMeta+a');
  await title(page).pressSequentially(text);
}

/** Simulates a full disk until the returned function is called. */
async function fillStorage(page: Page): Promise<() => Promise<void>> {
  await page.evaluate(() => {
    const { put } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('Full', 'QuotaExceededError');
    };
    window.addEventListener('free-storage', () => {
      IDBObjectStore.prototype.put = put;
    });
  });
  return () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event('free-storage'));
    });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Who is in the middle?').fill('Robin');
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveValue('Robin’s map');
});

test('typing is one undo step, by button and by keyboard', async ({ page }) => {
  await expect(undo(page)).toBeDisabled();
  await expect(redo(page)).toBeDisabled();
  await typeTitle(page, 'Family');
  await undo(page).click();
  await expect(heading(page)).toHaveText('Robin’s map');
  await expect(undo(page)).toBeDisabled();
  await expect(undo(page)).toBeFocused();

  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(heading(page)).toHaveText('Family');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(heading(page)).toHaveText('Robin’s map');
  await redo(page).click();
  await expect(title(page)).toHaveValue('Family');

  await expect(saveState(page)).toHaveText('Saved');
  await page.reload();
  await expect(title(page)).toHaveValue('Family');
});

test('opening a map moves the focus and names the tab', async ({ page }) => {
  await expect(page.getByRole('main', { name: 'Map' })).toBeFocused();
  await expect(page).toHaveTitle('Robin’s map – People Map');
  await page.getByRole('link', { name: 'All maps' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page).toHaveTitle('People Map');
});

test('a text field keeps its own undo', async ({ page }) => {
  await typeTitle(page, 'Family');
  await title(page).blur();
  await title(page).focus();
  await page.keyboard.press('End');
  await page.keyboard.type('!');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(title(page)).toBeFocused();
  // How much one native undo takes back differs between browsers.
  await expect(title(page)).toHaveValue(/^(Family|Robin’s map)$/);
  // The app's own undo would offer a redo.
  await expect(redo(page)).toBeDisabled();
  while (await undo(page).isEnabled()) await undo(page).click();
  await expect(title(page)).toHaveValue('Robin’s map');
});

test('clearing the title letter by letter keeps the old one', async ({
  page,
}) => {
  await title(page).focus();
  await page.keyboard.press('End');
  for (let left = 'Robin’s map'.length; left > 0; left -= 1)
    await page.keyboard.press('Backspace');
  await expect(title(page)).toHaveAccessibleDescription('A map needs a title.');
  await title(page).blur();
  await expect(title(page)).toHaveValue('Robin’s map');
  await expect(undo(page)).toBeDisabled();
});

test('the Back button keeps edits that could not be saved', async ({
  page,
}) => {
  const freeStorage = await fillStorage(page);
  await typeTitle(page, 'Family');
  await expect(saveState(page)).toHaveText('Not saved');
  await page.goBack();
  await expect(mapLink(page, 'Robin’s map')).toBeVisible();
  await page.goForward();
  await expect(title(page)).toHaveValue('Family');
  await expect(saveState(page)).toHaveText('Not saved');
  await expect(undo(page)).toBeEnabled();
  await freeStorage();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(saveState(page)).toHaveText('Saved');
  await expect(page.getByRole('main', { name: 'Map' })).toBeFocused();
});

test('leaving asks at once when the save fails', async ({ page }) => {
  await fillStorage(page);
  await typeTitle(page, 'Family');
  const leave = page.getByRole('link', { name: 'All maps' });
  await leave.click();
  const dialog = page.getByRole('alertdialog', {
    name: 'Leave without saving?',
  });
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(leave).toBeFocused();
  await leave.click();
  await dialog.getByRole('button', { name: 'Leave' }).click();
  await mapLink(page, 'Robin’s map').click();
  await expect(title(page)).toHaveValue('Robin’s map');
  await expect(saveState(page)).toHaveText('Saved');
});

test('an empty title is explained and never saved', async ({ page }) => {
  await title(page).fill('');
  await expect(title(page)).toHaveAccessibleDescription('A map needs a title.');
  await title(page).blur();
  await expect(title(page)).toHaveValue('Robin’s map');
});

test('leaving right after an edit saves it', async ({ page }) => {
  await typeTitle(page, 'Family');
  await page.getByRole('link', { name: 'All maps' }).click();
  await expect(mapLink(page, 'Family')).toBeVisible();
});

test('full storage is shown until the edit is saved', async ({ page }) => {
  const freeStorage = await fillStorage(page);
  await typeTitle(page, 'Family');
  const problem = page.getByRole('alert').filter({ hasText: 'no space left' });
  await expect(problem).toContainText('Your latest changes are not saved.');
  await expect(saveState(page)).toHaveText('Not saved');

  await page.getByRole('link', { name: 'All maps' }).click();
  const dialog = page.getByRole('alertdialog', {
    name: 'Leave without saving?',
  });
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(title(page)).toHaveValue('Family');

  await freeStorage();
  await problem.getByRole('button', { name: 'Try again' }).click();
  await expect(saveState(page)).toHaveText('Saved');
  await expect(problem).toBeHidden();
  await page.reload();
  await expect(title(page)).toHaveValue('Family');
});

test('an edit in a second tab is protected', async ({ page, context }) => {
  const otherTab = await context.newPage();
  await otherTab.goto(page.url());
  await typeTitle(otherTab, 'Theirs');
  await expect(saveState(otherTab)).toHaveText('Saved');

  await typeTitle(page, 'Mine');
  await expect(
    page.getByRole('alert').filter({ hasText: 'changed in another tab' })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Load the saved version' }).click();
  await page
    .getByRole('alertdialog', { name: 'Load the saved version?' })
    .getByRole('button', { name: 'Load it' })
    .click();
  await expect(title(page)).toHaveValue('Theirs');

  await typeTitle(page, 'Both');
  await expect(saveState(page)).toHaveText('Saved');
});

test('the browser asks before closing a tab with unsaved edits', async ({
  page,
}) => {
  await fillStorage(page);
  await typeTitle(page, 'Family');
  await expect(saveState(page)).toHaveText('Not saved');
  const asked = page.waitForEvent('dialog');
  await page.close({ runBeforeUnload: true });
  const dialog = await asked;
  expect(dialog.type()).toBe('beforeunload');
  await dialog.dismiss();
  await expect(title(page)).toHaveValue('Family');
});
