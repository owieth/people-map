import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import type { MapDocument } from '../src/model';
import { expect, test } from './test';

const panel = (page: Page) =>
  page.getByRole('complementary', { name: 'Details' });
const cardOnMap = (page: Page, name: string) =>
  page
    .getByRole('main', { name: 'Map' })
    .getByRole('button', { name: new RegExp(`^${name}`) });
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });

async function openSample(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the sample map' }).click();
  await expect(page.getByLabel('Map title')).toHaveValue('Clara’s people');
}

async function openPerson(page: Page, name: string): Promise<void> {
  await cardOnMap(page, name).click();
  await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText(name);
}

async function readSavedMap(page: Page): Promise<MapDocument> {
  await expect(page.getByTestId('save-state')).toHaveText('Saved');
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const opening = indexedDB.open('people-map');
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const reading = opening.result
            .transaction('maps')
            .objectStore('maps')
            .getAll();
          reading.onerror = () => reject(reading.error);
          reading.onsuccess = () => {
            opening.result.close();
            resolve(reading.result[0].document);
          };
        };
      })
  );
}

async function readPerson(page: Page, name: string) {
  const { people } = await readSavedMap(page);
  return people.find(person => person.name === name);
}

async function choosePerson(page: Page, text: string, option: RegExp) {
  await panel(page).getByLabel('Link to someone on the map').fill(text);
  await page.getByRole('option', { name: option }).click();
}

async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    // Base UI gives these a button role on purpose, for VoiceOver in Safari.
    .exclude('[data-base-ui-focus-guard]')
    .analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
}

test('every field of a person can be set and cleared', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Who is in the middle?').fill('Robin');
  await page.keyboard.press('Enter');
  await openPerson(page, 'Robin');
  const texts = {
    Nickname: 'nickname',
    'Relationship label': 'customLabel',
    Job: 'job',
    Workplace: 'workplace',
    Location: 'location',
    Note: 'note',
  };
  for (const [label, key] of Object.entries(texts))
    await panel(page).getByLabel(label, { exact: true }).fill(`My ${key}`);
  await panel(page).getByLabel('Gender').selectOption('Female');
  await panel(page).getByLabel('Day').fill('29');
  await panel(page).getByLabel('Month').selectOption('February');
  await panel(page).getByLabel('This person has died').check();

  const saved = {
    nickname: 'My nickname',
    customLabel: 'My customLabel',
    job: 'My job',
    workplace: 'My workplace',
    location: 'My location',
    note: 'My note',
    gender: 'female',
    birthday: { day: 29, month: 2 },
    deceased: true,
  };
  expect(await readPerson(page, 'Robin')).toMatchObject(saved);
  await panel(page).getByLabel('Year').pressSequentially('1988');
  expect(await readPerson(page, 'Robin')).toMatchObject({
    ...saved,
    birthday: { day: 29, month: 2, year: 1988 },
  });

  for (const label of [...Object.keys(texts), 'Day', 'Year (optional)'])
    await panel(page).getByLabel(label, { exact: true }).fill('');
  await panel(page).getByLabel('Month').selectOption('Month');
  await panel(page).getByLabel('Gender').selectOption('Not set');
  await panel(page).getByLabel('This person has died').uncheck();
  const cleared = await readPerson(page, 'Robin');
  expect(Object.keys(cleared ?? {}).sort()).toEqual(['id', 'name', 'order']);
});

test('invalid values are explained next to the field', async ({ page }) => {
  await openSample(page);
  await openPerson(page, 'Diane Foster');
  const name = panel(page).getByLabel('Name', { exact: true });
  await name.fill('');
  await expect(name).toHaveAccessibleDescription('Everyone needs a name.');
  await name.blur();
  await expect(name).toHaveValue('Diane Foster');

  await panel(page).getByLabel('Day').fill('31');
  await panel(page).getByLabel('Month').selectOption('February');
  const problem = panel(page).getByText('This date does not exist.');
  await expect(problem).toBeHidden();
  await panel(page).getByLabel('Job').focus();
  await expect(problem).toBeVisible();
  await panel(page).getByLabel('Day').fill('3');
  await expect(problem).toBeHidden();
  expect(await readPerson(page, 'Diane Foster')).toMatchObject({
    birthday: { day: 3, month: 2 },
  });
});

test('the label from the links shows next to a custom one', async ({
  page,
}) => {
  await openSample(page);
  await openPerson(page, 'Peter Whitfield');
  const label = panel(page).getByLabel('Relationship label');
  await expect(label).toHaveAccessibleDescription(/“Father”/);
  await label.fill('Dad');
  await expect(
    panel(page).locator('header').getByText('Dad', { exact: true })
  ).toBeVisible();
  await expect(label).toHaveAccessibleDescription(/“Father”/);
  await panel(page).getByLabel('Gender').selectOption('Not set');
  await expect(label).toHaveAccessibleDescription(/“Parent”/);
  await label.fill('');
  await expect(
    panel(page).locator('header').getByText('Parent', { exact: true })
  ).toBeVisible();
});

test('family links can be added, changed and removed', async ({ page }) => {
  await openSample(page);
  const before = await readSavedMap(page);
  await openPerson(page, 'Diane Foster');
  const links = panel(page).getByRole('group', { name: 'Family links' });

  const added = [
    { kind: 'Parent', name: 'Arthur Whitfield', type: 'Adoptive' },
    { kind: 'Child', name: 'Theodore Redfern', type: 'Step' },
    { kind: 'Partner', name: 'James Porter', type: 'Divorced' },
  ];
  for (const { kind, name, type } of added) {
    await choosePerson(page, name, new RegExp(name));
    await panel(page).getByLabel('They are the').selectOption(kind);
    await panel(page).getByLabel('Kind', { exact: true }).selectOption(type);
    await page.getByRole('button', { name: 'Add link' }).click();
    const row = links.getByLabel(new RegExp(`^Kind of link to ${name}`));
    await expect(row.locator('option:checked')).toHaveText(type);
    for (const option of await row.locator('option').allTextContents()) {
      await row.selectOption(option);
      await expect(row.locator('option:checked')).toHaveText(option);
    }
  }
  await choosePerson(page, 'Susan', /Susan Lanyon/);
  await panel(page).getByLabel('They are the').selectOption('Sibling');
  await page.getByRole('button', { name: 'Add link' }).click();

  for (const { name } of added) {
    await links
      .getByRole('button', { name: new RegExp(`^Remove the link to ${name}`) })
      .click();
    await expect(links).toBeFocused();
  }
  await links
    .getByRole('button', { name: /^Remove Susan Lanyon.* from the siblings/ })
    .click();
  const after = await readSavedMap(page);
  expect({ ...after, revision: 0 }).toEqual({ ...before, revision: 0 });
});

test('a link that is not possible is explained', async ({ page }) => {
  await openSample(page);
  await openPerson(page, 'Arthur Whitfield');
  await choosePerson(page, 'Clara', /Clara Whitfield/);
  await page.getByRole('button', { name: 'Add link' }).click();
  const form = panel(page).getByRole('form', { name: 'Add a family link' });
  await expect(form.getByRole('alert')).toHaveText(
    /^Clara Whitfield already comes after Arthur Whitfield in the family/
  );
  await expect(undo(page)).toBeDisabled();
});

test('groups can be created, renamed, ordered and deleted', async ({
  page,
}) => {
  await openSample(page);
  const groupsButton = page.getByRole('button', { name: 'Groups' });
  await groupsButton.click();
  const names = async () =>
    (await readSavedMap(page)).groups
      .toSorted((a, b) => a.order - b.order)
      .map(group => group.name);
  const before = await names();

  await panel(page).getByLabel('New group').fill('Choir');
  await page.keyboard.press('Enter');
  await expect(panel(page).getByLabel('New group')).toBeFocused();
  await expect(panel(page).getByLabel('New group')).toHaveValue('');
  expect(await names()).toEqual([...before, 'Choir']);

  await panel(page)
    .getByRole('listitem')
    .last()
    .getByLabel('Name')
    .fill('Quire');
  const type = panel(page).getByRole('listitem').last().getByLabel('Type');
  await type.selectOption('club');
  expect((await readSavedMap(page)).groups).toContainEqual(
    expect.objectContaining({ name: 'Quire', type: 'club' })
  );
  const moveUp = panel(page).getByRole('button', { name: 'Move Quire up' });
  await moveUp.click();
  await expect(moveUp).toBeFocused();
  expect(await names()).toEqual([
    ...before.slice(0, -1),
    'Quire',
    ...before.slice(-1),
  ]);

  const [first = ''] = before;
  await panel(page)
    .getByRole('button', { name: `Delete ${first}` })
    .click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toHaveAccessibleDescription(/They stay on the map/);
  await dialog.getByRole('button', { name: 'Delete group' }).click();
  const deleteFirst = panel(page).getByRole('button', {
    name: `Delete ${first}`,
  });
  await expect(deleteFirst).toBeHidden();
  expect(await names()).not.toContain(first);
  await undo(page).click();
  await expect(deleteFirst).toBeVisible();
  expect(await names()).toContain(first);

  await page.getByRole('button', { name: 'Close details' }).click();
  await expect(groupsButton).toBeFocused();
});

test('a person can join groups and change the main one', async ({ page }) => {
  await openSample(page);
  const { groups } = await readSavedMap(page);
  const [first, second] = groups.toSorted((a, b) => a.order - b.order);
  if (!first || !second) throw new Error('The sample needs two groups.');
  await openPerson(page, 'Diane Foster');
  const memberships = async () => {
    const map = await readSavedMap(page);
    const id = map.people.find(({ name }) => name === 'Diane Foster')?.id;
    return map.memberships
      .filter(entry => entry.personId === id)
      .map(({ groupId, primary }) => ({ groupId, primary }));
  };
  const checkbox = (name: string) =>
    panel(page).getByRole('checkbox', { name, exact: true });
  await checkbox(first.name).check();
  await checkbox(second.name).check();
  await panel(page)
    .getByRole('radio', { name: `${second.name} is the main group` })
    .check();
  expect(await memberships()).toEqual([
    { groupId: first.id, primary: false },
    { groupId: second.id, primary: true },
  ]);
  await checkbox(second.name).uncheck();
  expect(await memberships()).toEqual([{ groupId: first.id, primary: true }]);
});

test('deleting a person says what goes with them and can be undone', async ({
  page,
}) => {
  await openSample(page);
  const before = await readSavedMap(page);
  await openPerson(page, 'Peter Whitfield');
  await page.getByRole('button', { name: 'Delete this person' }).click();
  const dialog = page.getByRole('alertdialog', {
    name: 'Delete Peter Whitfield?',
  });
  await expect(dialog).toHaveAccessibleDescription(
    /the family links to .*Clara Whitfield.*the photo.*You can undo this/
  );
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(cardOnMap(page, 'Peter Whitfield')).toBeHidden();
  await expect(panel(page)).toBeHidden();
  await expect(page.getByRole('main', { name: 'Map' })).toBeFocused();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(cardOnMap(page, 'Peter Whitfield')).toBeVisible();
  const after = await readSavedMap(page);
  expect({ ...after, revision: 0 }).toEqual({ ...before, revision: 0 });

  await openPerson(page, 'Clara Whitfield');
  await expect(
    panel(page).getByText('The person in the middle cannot be deleted.')
  ).toBeVisible();
});

test('the focus moves into the panel and back', async ({ page }) => {
  await openSample(page);
  const card = cardOnMap(page, 'Peter Whitfield');
  await card.focus();
  await page.keyboard.press('Enter');
  const heading = panel(page).getByRole('heading', { level: 2 });
  await expect(heading).toBeFocused();

  const picker = panel(page).getByLabel('Link to someone on the map');
  await picker.fill('Cl');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toBeHidden();
  await expect(panel(page)).toBeVisible();

  await panel(page).getByLabel('Name', { exact: true }).fill('');
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(card).toBeFocused();
  await expect(undo(page)).toBeDisabled();
});

test('selecting the open person again moves the focus to the panel', async ({
  page,
}) => {
  await openSample(page);
  await openPerson(page, 'Peter Whitfield');
  await cardOnMap(page, 'Peter Whitfield').focus();
  await page.keyboard.press('Enter');
  await expect(panel(page).getByRole('heading', { level: 2 })).toBeFocused();
});

test('Escape clears the chosen person before it closes the panel', async ({
  page,
}) => {
  await openSample(page);
  await openPerson(page, 'Peter Whitfield');
  await choosePerson(page, 'Diane', /Diane Foster/);
  const picker = panel(page).getByLabel('Link to someone on the map');
  await expect(picker).toHaveValue(/Diane Foster/);
  await picker.press('Escape');
  await expect(picker).toHaveValue('');
  await expect(panel(page)).toBeVisible();
  await picker.press('Escape');
  await expect(panel(page)).toBeHidden();
});

test('the focus stays in the panel when undo removes the control', async ({
  page,
}) => {
  await openSample(page);
  await page.getByRole('button', { name: 'Groups' }).click();
  await panel(page).getByLabel('New group').fill('Choir');
  await page.keyboard.press('Enter');
  const rows = panel(page).getByRole('listitem');
  const count = await rows.count();
  await rows.last().getByRole('button', { name: 'Delete Choir' }).focus();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(rows).toHaveCount(count - 1);
  await expect(panel(page).getByRole('heading', { level: 2 })).toBeFocused();
});

test('a birthday that does not exist keeps the saved one', async ({ page }) => {
  await openSample(page);
  await openPerson(page, 'Diane Foster');
  const birthday = panel(page).getByRole('group', { name: 'Birthday' });
  const day = birthday.getByLabel('Day');
  await birthday.getByLabel('Month').selectOption('2');
  await day.fill('12');
  await birthday.getByLabel('Year').fill('');
  await panel(page).getByLabel('Job').focus();
  await day.selectText();
  await day.pressSequentially('31');
  await panel(page).getByLabel('Job').focus();
  await expect(birthday.getByRole('alert')).toContainText('does not exist');
  await expect(day).toHaveValue('31');
  await expect(day).toHaveAttribute('aria-invalid', 'true');
  expect((await readPerson(page, 'Diane Foster'))?.birthday).toEqual({
    day: 12,
    month: 2,
  });
});

test('a removed photo comes back with undo', async ({ page }) => {
  await openSample(page);
  await openPerson(page, 'Peter Whitfield');
  const photo = panel(page).getByRole('img', { name: 'Peter Whitfield' });
  await expect(photo).toHaveJSProperty('naturalWidth', 512);
  await panel(page).getByRole('button', { name: 'Remove photo' }).click();
  await expect(photo).toBeHidden();
  await expect(panel(page).getByRole('heading', { level: 2 })).toBeFocused();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(photo).toHaveJSProperty('naturalWidth', 512);
});

for (const width of [1280, 360]) {
  test(`the panel is accessible and fits at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await openSample(page);
    await openPerson(page, 'Clara Whitfield');
    await expectAccessible(page);
    await panel(page).getByRole('button', { name: 'Edit groups' }).click();
    await expect(panel(page).getByLabel('New group')).toBeVisible();
    await expectAccessible(page);
    expect(
      await page.evaluate(() => {
        const { scrollWidth, scrollHeight } = document.documentElement;
        return { scrollWidth, scrollHeight };
      })
    ).toEqual({ scrollWidth: width, scrollHeight: 740 });
  });
}
