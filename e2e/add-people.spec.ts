import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './test';

const card = (page: Page, label: string) =>
  page.getByRole('button', { name: label, exact: true });
const cards = (page: Page) => page.locator('[data-person-id]');
const add = (page: Page, label: string) =>
  page.getByRole('button', { name: `Add ${label}`, exact: true });
const emptyGroup = (page: Page, name: string) =>
  page.getByRole('group', { name, exact: true });
const input = (page: Page, label: string) =>
  page.getByRole('textbox', { name: label, exact: true });
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });

/** Safari on macOS reaches buttons with Option and Tab. */
const tabKey = (browserName: string) =>
  browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';

async function createMap(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByLabel('Who is in the middle?').fill('Robin');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main', { name: 'Map' })).toBeFocused();
  await expect(cards(page)).toHaveCount(1);
}

async function openSampleOnPhone(page: Page): Promise<void> {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the sample map' }).click();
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
  const tab = tabKey(browserName);
  const tabTo = async (target: Locator, key = tab) => {
    for (let presses = 0; presses < 15; presses++) {
      if (await target.evaluate(node => node === document.activeElement))
        return;
      await page.keyboard.press(key);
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

  await tabTo(add(page, 'group'), `Shift+${tab}`);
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

test('a group on the map has its own button', async ({ page }) => {
  await createMap(page);
  await add(page, 'group').click();
  await typeName(page, 'Choir');
  await typeName(page, 'Ines');
  await page.keyboard.press('Escape');
  await add(page, 'person to Choir').click();
  await typeName(page, 'Lena');
  await expect(card(page, 'Lena, Choir')).toBeVisible();
  await expectReady(page, input(page, 'Choir'));
  await page.keyboard.press('Escape');
  await expect(add(page, 'person to Choir')).toBeFocused();
});

test('a new group is on screen with its button before it has people', async ({
  page,
}) => {
  await createMap(page);
  // From the panel.
  await page.getByRole('button', { name: 'Groups' }).click();
  await page.getByLabel('New group').fill('Book club');
  await page
    .getByRole('button', { name: 'Add group', exact: true })
    .last()
    .click();
  await expect(emptyGroup(page, 'Book club')).toBeInViewport({ ratio: 0.99 });

  // From the map.
  await page
    .getByRole('main', { name: 'Map' })
    .getByRole('button', { name: 'Add group' })
    .click();
  await typeName(page, 'Choir');
  await expect(emptyGroup(page, 'Choir')).toBeInViewport({ ratio: 0.99 });
  await page.keyboard.press('Escape');
  await expect(emptyGroup(page, 'Choir')).toBeVisible();
  await expectAccessible(page);

  await add(page, 'person to Book club').click();
  const field = page
    .getByRole('main', { name: 'Map' })
    .getByRole('textbox', { name: 'Book club' });
  const before = await field.boundingBox();
  await typeName(page, 'Ines');
  await expect(card(page, 'Ines, Book club')).toBeVisible();
  // The group has moved into the map, but the input has not.
  expect(await field.boundingBox()).toEqual(before);
  await expectReady(page, field);
  await typeName(page, 'Tom');
  await expect(card(page, 'Tom, Book club')).toBeVisible();
  await expectReady(page, field);
  await page.keyboard.press('Escape');
  await expect(emptyGroup(page, 'Book club')).toBeHidden();
  await expect(add(page, 'person to Book club')).toBeFocused();
  await expect(emptyGroup(page, 'Choir')).toBeVisible();
});

test('on a phone, each new group comes into view above the panel', async ({
  page,
}) => {
  await openSampleOnPhone(page);
  await page.getByRole('button', { name: 'Groups' }).click();
  const names = ['Choir', 'Book club', 'Running', 'Chess', 'Garden', 'Theatre'];
  for (const name of names) {
    await page.getByLabel('New group').fill(name);
    await page.keyboard.press('Enter');
    await expect(add(page, `person to ${name}`)).toBeInViewport({
      ratio: 0.99,
    });
    await expect(page.getByLabel('New group')).toBeFocused();
  }

  await expect(add(page, 'person to Choir')).not.toBeInViewport();
  await emptyGroup(page, 'Theatre').hover();
  await page.mouse.wheel(0, -2000);
  await expect(add(page, 'person to Choir')).toBeInViewport({ ratio: 0.99 });
  await add(page, 'person to Choir').click();
  await page.keyboard.type('Ines');
  await page.keyboard.press('Enter');
  await expect(card(page, 'Ines, Choir')).toBeAttached();
});

test('a group keeps its button when its people are drawn elsewhere', async ({
  page,
}) => {
  await createMap(page);
  await add(page, 'group').click();
  await typeName(page, 'Choir');
  await page.keyboard.press('Escape');
  await card(page, 'Robin').click();
  await page.getByRole('checkbox', { name: 'Choir' }).click();
  await expect(card(page, 'Robin, Also in Choir')).toBeVisible();
  await expect(add(page, 'person to Choir')).toBeVisible();
});

test('one click changes what is added, also in the row at the top', async ({
  page,
}) => {
  await openSampleOnPhone(page);
  await add(page, 'sibling of Clara Whitfield').click();
  await add(page, 'child of Clara Whitfield').click();
  await expectReady(page, input(page, 'Child'));
  await add(page, 'group').click();
  await expectReady(page, input(page, 'Group'));
});

test('zooming keeps a name that is not added yet', async ({ page }) => {
  await openSampleOnPhone(page);
  await add(page, 'sibling of Clara Whitfield').click();
  await page.keyboard.type('Al');
  const clara = page.getByRole('button', { name: /^Clara Whitfield/ });
  const before = await clara.boundingBox();
  await page.mouse.move(195, 700);
  await page.keyboard.down('Control');
  for (let turns = 0; turns < 6; turns++) await page.mouse.wheel(0, -30);
  await page.keyboard.up('Control');
  await expect
    .poll(async () => (await clara.boundingBox())?.width)
    .toBeGreaterThan(2 * (before?.width ?? 0));
  await expect(input(page, 'Sibling')).toHaveValue('Al');
  await expect(input(page, 'Sibling')).toBeFocused();
});

test('a closed input takes the focus back only once', async ({ page }) => {
  await openSampleOnPhone(page);
  await add(page, 'sibling of Clara Whitfield').click();
  await page.keyboard.press('Escape');
  await expect(add(page, 'sibling of Clara Whitfield')).toBeFocused();
  const clara = page.getByRole('button', { name: /^Clara Whitfield/ });
  await clara.focus();
  for (let presses = 0; presses < 4; presses++) await page.keyboard.press('+');
  // Around the card now, so the button is a new one.
  await expect(add(page, 'sibling of Clara Whitfield')).toHaveText('');
  await expect(clara).toBeFocused();
});

test('undo closes an input whose person or group is gone', async ({ page }) => {
  await createMap(page);
  await add(page, 'sibling of Robin').click();
  await typeName(page, 'Alex');
  await card(page, 'Alex, Sibling').click();
  await add(page, 'child of Alex').click();
  await undo(page).click();
  await expect(input(page, 'Child')).toBeHidden();
  await expect(card(page, 'Alex, Sibling')).toBeHidden();
  await expect(add(page, 'sibling of Robin')).toBeVisible();

  await add(page, 'group').click();
  await typeName(page, 'Choir');
  await undo(page).click();
  await expect(input(page, 'Choir')).toBeHidden();
  await expect(add(page, 'group')).toBeVisible();
});

test('another button adds the typed name first', async ({ page }) => {
  await createMap(page);
  await add(page, 'mother of Robin').click();
  await page.keyboard.type('Maria');
  await add(page, 'partner of Robin').click();
  await expect(card(page, 'Maria, Mother')).toBeVisible();
  await expectReady(page, input(page, 'Partner'));
  await page.keyboard.type('Sam');
  await add(page, 'group').click();
  await expect(card(page, 'Sam, Partner')).toBeVisible();
  await expectReady(page, input(page, 'Group'));
  await page.keyboard.type('Choir');
  await add(page, 'sibling of Robin').click();
  await expectReady(page, input(page, 'Sibling'));
  await expect(cards(page)).toHaveCount(3);

  // One step for the group, one for Sam.
  await undo(page).click();
  await undo(page).click();
  await expect(card(page, 'Sam, Partner')).toBeHidden();
  await expect(card(page, 'Maria, Mother')).toBeVisible();
});

test('leaving the input adds the name once, as one undo step', async ({
  page,
  browserName,
}) => {
  await createMap(page);
  await add(page, 'sibling of Robin').click();
  await page.keyboard.type('Alex');
  // The label belongs to the input.
  await page.getByText('Sibling', { exact: true }).click();
  await expect(input(page, 'Sibling')).toHaveValue('Alex');
  await expect(cards(page)).toHaveCount(1);
  await page.mouse.click(300, 600);
  await expect(card(page, 'Alex, Sibling')).toBeVisible();
  await expect(input(page, 'Sibling')).toBeHidden();
  await undo(page).click();
  await expect(cards(page)).toHaveCount(1);
  await expect(undo(page)).toBeDisabled();

  await add(page, 'sibling of Robin').click();
  await page.keyboard.type('Kim');
  await page.keyboard.press(tabKey(browserName));
  await expect(card(page, 'Kim, Sibling')).toBeVisible();
  await expect(input(page, 'Sibling')).toBeHidden();
  await expect(cards(page)).toHaveCount(2);
});

test('Enter and then leaving adds nobody twice', async ({ page }) => {
  await createMap(page);
  await add(page, 'mother of Robin').click();
  // From mother to father the input is replaced, from sibling to sibling not.
  for (const [name, count] of [
    ['Maria', 2],
    ['Peter', 3],
    ['Alex', 4],
  ] as const) {
    await typeName(page, name);
    await expect(cards(page)).toHaveCount(count);
  }
  await page.mouse.click(300, 600);
  await expect(input(page, 'Sibling')).toBeHidden();
  await expect(cards(page)).toHaveCount(4);
  for (let steps = 0; steps < 3; steps++) await undo(page).click();
  await expect(cards(page)).toHaveCount(1);
  await expect(undo(page)).toBeDisabled();
});

test('Escape drops the typed name', async ({ page }) => {
  await createMap(page);
  await add(page, 'sibling of Robin').click();
  await page.keyboard.type('Alex');
  await page.keyboard.press('Escape');
  await expect(add(page, 'sibling of Robin')).toBeFocused();
  await expect(cards(page)).toHaveCount(1);
  await expect(undo(page)).toBeDisabled();
  await page.keyboard.press('Enter');
  await expectReady(page, input(page, 'Sibling'));
});

test('leaving for a card selects that card, though it moves', async ({
  page,
}) => {
  await createMap(page);
  await add(page, 'sibling of Robin').click();
  await typeName(page, 'Alex');
  await page.keyboard.type('Kim');
  const alex = card(page, 'Alex, Sibling');
  const before = await alex.boundingBox();
  if (!before) throw new Error('Alex is not on screen');
  const x = before.x + before.width - 4;
  await page.mouse.move(x, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await expect(card(page, 'Kim, Sibling')).toBeVisible();
  const after = await alex.boundingBox();
  expect((after?.x ?? x) + (after?.width ?? 0)).toBeLessThan(x);
  await expect(alex).toHaveAttribute('aria-pressed', 'true');
});

test('one click on a button of the panel adds the name and works', async ({
  page,
}) => {
  await createMap(page);
  await add(page, 'sibling of Robin').click();
  await typeName(page, 'Alex');
  await page.keyboard.press('Escape');
  await card(page, 'Alex, Sibling').click();
  await add(page, 'sibling of Alex').click();
  await page.keyboard.type('Kim');
  // Kim adds a row above this button.
  await page.getByRole('button', { name: 'Delete this person' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card(page, 'Kim, Sibling')).toBeVisible();
});

test('Undo takes back the typed name, and Redo returns it', async ({
  page,
}) => {
  await createMap(page);
  await add(page, 'sibling of Robin').click();
  await typeName(page, 'Alex');
  await page.keyboard.type('Kim');
  await undo(page).click();
  await expect(input(page, 'Sibling')).toBeHidden();
  await expect(card(page, 'Kim, Sibling')).toBeHidden();
  await expect(card(page, 'Alex, Sibling')).toBeVisible();
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(card(page, 'Kim, Sibling')).toBeVisible();
});

test('leaving the page keeps the typed name', async ({ page }) => {
  await createMap(page);
  await add(page, 'sibling of Robin').click();
  await page.keyboard.type('Alex');
  await page.goBack();
  await page.goForward();
  await expect(card(page, 'Alex, Sibling')).toBeVisible();

  await add(page, 'sibling of Robin').click();
  await page.keyboard.type('Kim');
  const asking = page.waitForEvent('dialog');
  await page.evaluate(() => {
    setTimeout(() => location.reload());
  });
  const dialog = await asking;
  expect(dialog.type()).toBe('beforeunload');
  await dialog.dismiss();
  await expect(card(page, 'Kim, Sibling')).toBeVisible();
  await expect(cards(page)).toHaveCount(3);
});

test('leaving the name of a group says that it is there', async ({ page }) => {
  await createMap(page);
  await add(page, 'group').click();
  await page.keyboard.type('Choir');
  await page.mouse.click(300, 600);
  await expect(add(page, 'group')).toBeVisible();
  await expect(page.getByText('Group Choir is ready.')).toBeAttached();
});

test('Enter while composing text adds nobody', async ({
  page,
  browserName,
}) => {
  await createMap(page);
  await add(page, 'sibling of Robin').click();
  const field = input(page, 'Sibling');
  if (browserName === 'chromium') {
    const session = await page.context().newCDPSession(page);
    await session.send('Input.imeSetComposition', {
      text: 'はな',
      selectionStart: 2,
      selectionEnd: 2,
    });
    await expect(field).toHaveValue('はな');
    await page.keyboard.press('Enter');
    await expect(cards(page)).toHaveCount(1);
    await session.send('Input.insertText', { text: '花子' });
  } else {
    // Playwright cannot compose in WebKit, so only the events are simulated.
    await field.dispatchEvent('compositionstart');
    await page.keyboard.insertText('花子');
    await page.keyboard.press('Enter');
    await expect(cards(page)).toHaveCount(1);
    await field.dispatchEvent('compositionend');
    const isSubmitting = await field.evaluate(node =>
      node.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          keyCode: 229,
          bubbles: true,
          cancelable: true,
        })
      )
    );
    expect(isSubmitting).toBe(false);
  }
  await expect(field).toHaveValue('花子');
  await page.keyboard.press('Enter');
  await expect(card(page, '花子, Sibling')).toBeVisible();
  await expect(cards(page)).toHaveCount(2);
  await expectReady(page, field);
});

test('the buttons work on a phone', async ({ page }) => {
  await openSampleOnPhone(page);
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
