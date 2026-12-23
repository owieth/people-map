import type { Page } from '@playwright/test';
import { expect, test } from './test';

const panel = (page: Page) =>
  page.getByRole('complementary', { name: 'Details' });
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });
const redo = (page: Page) => page.getByRole('button', { name: 'Redo' });

async function openPeter(page: Page): Promise<void> {
  await page
    .getByRole('main', { name: 'Map' })
    .getByRole('button', { name: /^Peter Whitfield/ })
    .click();
}

/** Each has one edit before the clearing, close enough to be lost with it. */
const REQUIRED_NAMES = [
  {
    kind: 'person',
    name: 'Peter Whitfield',
    problem: 'Everyone needs a name.',
    field: (page: Page) =>
      panel(page).getByRole('textbox', { name: 'Name', exact: true }),
    async editBefore(page: Page) {
      await openPeter(page);
      await panel(page).getByLabel('Job').fill('Pilot');
    },
    expectEdit: async (page: Page, isThere: boolean) => {
      const job = panel(page).getByLabel('Job');
      if (isThere) await expect(job).toHaveValue('Pilot');
      else await expect(job).not.toHaveValue('Pilot');
    },
    reopen: openPeter,
  },
  {
    kind: 'group',
    name: 'Choir',
    problem: 'A group needs a name.',
    field: (page: Page) => panel(page).getByLabel('Name').last(),
    async editBefore(page: Page) {
      await page.getByRole('button', { name: 'Groups' }).click();
      await panel(page).getByLabel('New group').fill('Choir');
      await page.keyboard.press('Enter');
    },
    expectEdit: (page: Page, isThere: boolean) =>
      expect(
        panel(page).getByRole('button', { name: 'Delete Choir' })
      ).toHaveCount(isThere ? 1 : 0),
    reopen: (page: Page) =>
      page.getByRole('button', { name: 'Groups' }).click(),
  },
  {
    kind: 'map',
    name: 'Family',
    problem: 'A map needs a title.',
    field: (page: Page) => page.getByLabel('Map title'),
    async editBefore(page: Page) {
      await page.getByLabel('Map title').fill('Family');
      await page.getByLabel('Map title').blur();
    },
    expectEdit: (page: Page, isThere: boolean) =>
      expect(page.getByLabel('Map title')).toHaveValue(
        isThere ? 'Family' : 'Clara’s people'
      ),
    reopen: null,
  },
];

for (const subject of REQUIRED_NAMES) {
  const { kind, name, problem, field, editBefore, expectEdit, reopen } =
    subject;

  test.describe(`the name of a ${kind}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/');
      await page.getByRole('button', { name: 'Open the sample map' }).click();
      await expect(page.getByLabel('Map title')).toHaveValue('Clara’s people');
      await editBefore(page);
      await expectEdit(page, true);
      await field(page).focus();
    });

    async function clearLetterByLetter(page: Page) {
      await page.keyboard.press('End');
      for (let left = name.length; left > 0; left -= 1)
        await page.keyboard.press('Backspace');
      await expect(field(page)).toHaveAccessibleDescription(problem);
    }

    async function clearAtOnce(page: Page) {
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.press('Backspace');
      await expect(field(page)).toHaveAccessibleDescription(problem);
    }

    /** The clearing left no trace: undo and redo know only the edit before it. */
    async function expectNoStep(page: Page) {
      await expect(field(page)).toHaveValue(name);
      await expectEdit(page, true);
      await expect(redo(page)).toBeDisabled();
      await undo(page).click();
      await expectEdit(page, false);
      await expect(undo(page)).toBeDisabled();
      await redo(page).click();
      await expectEdit(page, true);
      await expect(redo(page)).toBeDisabled();
    }

    for (const clear of [clearLetterByLetter, clearAtOnce]) {
      const how = clear === clearAtOnce ? 'at once' : 'letter by letter';

      test(`cleared ${how}, comes back with one undo`, async ({ page }) => {
        await clear(page);
        await undo(page).click();
        await expect(field(page)).toHaveValue(name);
        await expectEdit(page, true);
        await expect(field(page)).toBeFocused();
        await expectNoStep(page);
      });

      test(`cleared ${how}, comes back on leaving the field`, async ({
        page,
      }) => {
        await clear(page);
        await field(page).blur();
        await expectNoStep(page);
      });
    }

    test('typed again after clearing is one step', async ({ page }) => {
      await clearLetterByLetter(page);
      await page.keyboard.type('New');
      await field(page).blur();
      await undo(page).click();
      await expect(field(page)).toHaveValue(name);
      await redo(page).click();
      await expect(field(page)).toHaveValue('New');
    });

    if (reopen) {
      test('cleared, comes back when Escape closes the panel', async ({
        page,
      }) => {
        await clearLetterByLetter(page);
        await page.keyboard.press('Escape');
        await expect(panel(page)).toBeHidden();
        await reopen(page);
        await expectNoStep(page);
      });
    }
  });
}

test('the Back button does not keep half a title', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the sample map' }).click();
  const title = page.getByLabel('Map title');
  await title.focus();
  await page.keyboard.press('End');
  for (let left = 'Clara’s people'.length; left > 0; left -= 1)
    await page.keyboard.press('Backspace');
  await expect(title).toHaveAccessibleDescription('A map needs a title.');
  await page.goBack();
  await expect(
    page.getByRole('link', { name: 'Clara’s people', exact: true })
  ).toBeVisible();
});

test('an incomplete birthday is explained when the list had no focus', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the sample map' }).click();
  await openPeter(page);
  const birthday = panel(page).getByRole('group', { name: 'Birthday' });
  const month = birthday.getByLabel('Month');
  await month.evaluate((list: HTMLSelectElement) => {
    list.value = '';
    list.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(month).toBeFocused();
  await panel(page).getByLabel('Job').fill('Pilot');
  await expect(birthday.getByRole('alert')).toContainText('a day and a month');
  await expect(month).toHaveValue('');
});

test('undo takes back a date that does not exist, not the edit before it', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the sample map' }).click();
  await openPeter(page);
  const job = panel(page).getByLabel('Job');
  const birthday = panel(page).getByRole('group', { name: 'Birthday' });
  const day = birthday.getByLabel('Day');
  const savedDay = await day.inputValue();
  await job.fill('Pilot');
  await day.selectText();
  await day.pressSequentially('99');
  await undo(page).click();
  await expect(day).toHaveValue(savedDay);
  await expect(job).toHaveValue('Pilot');
  await undo(page).click();
  await expect(job).not.toHaveValue('Pilot');
});
