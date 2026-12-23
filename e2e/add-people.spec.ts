import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './test';

const card = (page: Page, label: string) =>
  page.getByRole('button', { name: label, exact: true });
const cards = (page: Page) => page.locator('[data-person-id]');
const add = (page: Page, label: string) =>
  page.getByRole('button', { name: `Add ${label}`, exact: true });
const input = (page: Page, label: string) =>
  page.getByRole('textbox', { name: label, exact: true });
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });

async function createMap(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByLabel('Who is in the middle?').fill('Robin');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main', { name: 'Map' })).toBeFocused();
  await expect(cards(page)).toHaveCount(1);
}

/** Types into whatever has the focus, as a person would. */
async function typeName(page: Page, name: string): Promise<void> {
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
}

async function expectReady(page: Page, field: Locator): Promise<void> {
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('');
  await expect(field).toBeInViewport({ ratio: 0.99 });
}

async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .exclude('[data-base-ui-focus-guard]')
    .analyze();
  expect(violations).toEqual([]);
}

test('a sibling takes three interactions, the next one two', async ({
  page,
}) => {
  await createMap(page);
  await add(page, 'sibling of Robin').click();
  await page.keyboard.type('Alex');
  await page.keyboard.press('Enter');
  await expect(card(page, 'Alex, Sibling')).toBeVisible();

  await expectReady(page, input(page, 'Sibling'));
  await typeName(page, 'Kim');
  await expect(card(page, 'Kim, Sibling')).toBeVisible();
  await expectReady(page, input(page, 'Sibling'));
  await expectAccessible(page);

  await undo(page).click();
  await expect(card(page, 'Kim, Sibling')).toBeHidden();
  await expect(card(page, 'Alex, Sibling')).toBeVisible();
});

test('parents added later belong to the siblings too', async ({ page }) => {
  await createMap(page);
  await add(page, 'sibling of Robin').click();
  await typeName(page, 'Alex');
  await add(page, 'mother of Robin').click();
  await typeName(page, 'Maria');
  await expect(card(page, 'Maria, Mother')).toBeVisible();
  await expectReady(page, input(page, 'Father'));
  await typeName(page, 'Peter');
  await expect(card(page, 'Peter, Father')).toBeVisible();
  await page.keyboard.press('Escape');

  // Alex has both parents when no parent can be added.
  await card(page, 'Alex, Sibling').click();
  await expect(add(page, 'sibling of Alex')).toBeVisible();
  await expect(add(page, 'mother of Alex')).toBeHidden();
  await expect(add(page, 'father of Alex')).toBeHidden();
});

test('a whole family and a group, with the keyboard only', async ({
  page,
  browserName,
}) => {
  // Safari on macOS reaches buttons with Option and Tab.
  const tab =
    browserName === 'webkit' && process.platform === 'darwin'
      ? 'Alt+Tab'
      : 'Tab';
  const tabTo = async (target: Locator) => {
    for (let presses = 0; presses < 15; presses++) {
      if (await target.evaluate(node => node === document.activeElement))
        return;
      await page.keyboard.press(tab);
    }
    await expect(target).toBeFocused();
  };

  await createMap(page);
  await tabTo(add(page, 'mother of Robin'));
  await page.keyboard.press('Enter');
  await typeName(page, 'Maria');
  await expectReady(page, input(page, 'Father'));
  await typeName(page, 'Peter');
  await expectReady(page, input(page, 'Sibling'));
  await typeName(page, 'Alex');
  await expectReady(page, input(page, 'Sibling'));
  await page.keyboard.press('Escape');
  await expect(add(page, 'sibling of Robin')).toBeFocused();

  await tabTo(add(page, 'partner of Robin'));
  await page.keyboard.press('Enter');
  await typeName(page, 'Sam');
  await expectReady(page, input(page, 'Child'));
  await typeName(page, 'Noa');
  await expectReady(page, input(page, 'Child'));
  await page.keyboard.press('Enter');
  await expect(add(page, 'child of Robin')).toBeFocused();

  await page.getByRole('main', { name: 'Map' }).focus();
  await tabTo(add(page, 'group'));
  await page.keyboard.press('Enter');
  await typeName(page, 'Choir');
  await expectReady(page, input(page, 'Choir'));
  await typeName(page, 'Ines');
  await typeName(page, 'Tom');
  await expectReady(page, input(page, 'Choir'));
  await page.keyboard.press('Escape');
  await expect(add(page, 'group')).toBeFocused();

  await expect(cards(page)).toHaveCount(8);
  for (const label of [
    'Maria, Mother',
    'Peter, Father',
    'Alex, Sibling',
    'Sam, Partner',
    'Noa, Child',
  ])
    await expect(card(page, label)).toBeVisible();
  await expectAccessible(page);
});

test('the buttons work on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the sample map' }).click();
  await add(page, 'sibling of Clara Whitfield').click();
  await typeName(page, 'Alex');
  await expect(card(page, 'Alex, Sibling')).toBeVisible();
  await expectReady(page, input(page, 'Sibling'));
  await expectAccessible(page);
});

test('no buttons in print', async ({ page }) => {
  await createMap(page);
  await expect(add(page, 'sibling of Robin')).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(add(page, 'sibling of Robin')).toBeHidden();
  await expect(add(page, 'group')).toBeHidden();
});
