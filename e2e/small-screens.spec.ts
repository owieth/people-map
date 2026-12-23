import type { Locator, Page } from '@playwright/test';
import { FIXTURES } from '../src/sample/fixtures';
import { openDocument, openSample } from './open-map';
import { expect, test } from './test';

const map = (page: Page) => page.getByRole('main', { name: 'Map' });
const panel = (page: Page) =>
  page.getByRole('complementary', { name: 'Details' });
const card = (page: Page, name: string) =>
  map(page).getByRole('button', { name: new RegExp(`^${name}`) });

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Not on screen');
  return box;
}

/** On screen, large enough to read, and with nothing on top of it. */
async function expectRecognisable(page: Page, name: string, minWidth = 75) {
  await expect
    .poll(async () => (await boxOf(card(page, name))).width)
    .toBeGreaterThan(minWidth);
  await expect(card(page, name)).toBeInViewport({ ratio: 1 });
  const covered = await card(page, name).evaluate(element => {
    const { left, top, width, height } = element.getBoundingClientRect();
    const spots = [0.1, 0.5, 0.9].flatMap(x =>
      [0.1, 0.5, 0.9].map(y => [left + x * width, top + y * height])
    );
    return spots.filter(
      ([x = 0, y = 0]) => !element.contains(document.elementFromPoint(x, y))
    );
  });
  expect(covered).toEqual([]);
}

for (const { width, height, isBeside } of [
  { width: 740, height: 360, isBeside: true },
  { width: 667, height: 375, isBeside: true },
  { width: 568, height: 320, isBeside: true },
  { width: 360, height: 740, isBeside: false },
  { width: 360, height: 640, isBeside: false },
]) {
  test(`the selected person stays recognisable at ${width} × ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openSample(page);
    const whole = await boxOf(card(page, 'Clara Whitfield'));
    await card(page, 'Clara Whitfield').click();
    await expectRecognisable(page, 'Clara Whitfield');

    const mapBox = await boxOf(map(page));
    const panelBox = await boxOf(panel(page));
    if (isBeside) {
      expect(panelBox.x).toBeGreaterThanOrEqual(mapBox.x + mapBox.width);
      expect(panelBox.height).toBe(mapBox.height);
    } else expect(panelBox.y).toBeGreaterThanOrEqual(mapBox.y + mapBox.height);

    // The whole map is one tap away, and from there anyone else.
    await page.getByRole('button', { name: 'Show whole map' }).click();
    await expect(card(page, 'Robert Lanyon')).toBeInViewport({ ratio: 1 });
    await card(page, 'Robert Lanyon').click();
    await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText(
      'Robert Lanyon'
    );
    await expectRecognisable(page, 'Robert Lanyon');

    await page.getByRole('button', { name: 'Close details' }).click();
    await expect
      .poll(() => boxOf(card(page, 'Clara Whitfield')))
      .toEqual(whole);
    const { scrollWidth, scrollHeight } = await page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement;
      return { scrollWidth, scrollHeight };
    });
    expect({ scrollWidth, scrollHeight }).toEqual({
      scrollWidth: width,
      scrollHeight: height,
    });
  });
}

for (const [width, height] of [
  [360, 640],
  [320, 568],
  [740, 360],
  [480, 320],
] as const) {
  test(`a failed save leaves room for map and details at ${width} × ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openSample(page);
    await page.evaluate(() => {
      IDBObjectStore.prototype.put = () => {
        throw new DOMException('Full', 'QuotaExceededError');
      };
    });
    await page.getByLabel('Map title').fill('Family');
    await expect(page.getByTestId('save-state')).toHaveText('Not saved');
    await page.getByRole('button', { name: 'Groups' }).click();
    expect((await boxOf(map(page))).height).toBeGreaterThanOrEqual(96);
    expect((await boxOf(panel(page))).height).toBeGreaterThanOrEqual(96);
    expect(
      await page.evaluate(() => document.documentElement.scrollHeight)
    ).toBe(height);
  });
}

for (const [width, height] of [
  [740, 360],
  [360, 740],
] as const) {
  test.describe(`at ${width} × ${height}`, () => {
    test.use({ viewport: { width, height } });

    test('closing details brings the whole map back after tabbing', async ({
      page,
    }) => {
      await openSample(page);
      const clara = card(page, 'Clara Whitfield');
      const whole = await boxOf(clara);
      await clara.focus();
      await page.keyboard.press('Enter');
      await expectRecognisable(page, 'Clara Whitfield');
      const near = await boxOf(clara);
      await card(page, 'Robert Lanyon').focus();
      await page.keyboard.press('Shift+Tab');
      await expect.poll(() => boxOf(clara)).not.toEqual(near);
      await page.getByRole('button', { name: 'Close details' }).click();
      await expect.poll(() => boxOf(clara)).toEqual(whole);
    });

    test('a person is recognisable after a small pan', async ({ page }) => {
      await openSample(page);
      const { x, y } = await boxOf(map(page));
      await page.mouse.move(x + 20, y + 140);
      await page.mouse.down();
      await page.mouse.move(x + 40, y + 140, { steps: 4 });
      await page.mouse.up();
      await card(page, 'Clara Whitfield').click();
      await expectRecognisable(page, 'Clara Whitfield');
    });

    test('a double click opens the person under it', async ({ page }) => {
      await openSample(page);
      for (const name of ['Clara Whitfield', 'Robert Lanyon']) {
        const box = await boxOf(card(page, name));
        await page.mouse.dblclick(
          box.x + box.width / 2,
          box.y + box.height / 2,
          { delay: 60 }
        );
        await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText(
          name
        );
        await expectRecognisable(page, name);
        await page.getByRole('button', { name: 'Show whole map' }).click();
      }
    });
  });
}

test('the note about the page does not cover the selected person', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const { sixtyPeople } = FIXTURES;
  await openDocument(page, {
    ...sixtyPeople,
    page: { ...sixtyPeople.page, paper: 'a4', orientation: 'portrait' },
  });
  const note = page.getByRole('button', { name: 'Dismiss' });
  await expect(note).toBeVisible();
  const { name } = sixtyPeople.people.find(
    ({ id }) => id === sixtyPeople.centerPersonId
  )!;
  await card(page, name).click();
  await expectRecognisable(page, name);
  await page.getByRole('button', { name: 'Close details' }).click();
  await expect(note).toBeVisible();
});

test('a person chosen in a zoomed map is not behind the buttons', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openSample(page);
  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  for (let step = 0; step < 3; step += 1) await zoomIn.click();
  for (const name of ['Clara Whitfield', 'Hannah Whitfield']) {
    await card(page, name).focus();
    await page.keyboard.press('Enter');
    await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText(
      name
    );
    await expectRecognisable(page, name, 56);
  }
});

test('choosing the selected person again comes closer again', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openSample(page);
  const clara = card(page, 'Clara Whitfield');
  await clara.click();
  await expectRecognisable(page, 'Clara Whitfield');
  await page.getByRole('button', { name: 'Show whole map' }).click();
  await expect.poll(async () => (await boxOf(clara)).width).toBeLessThan(56);
  await clara.click();
  await expectRecognisable(page, 'Clara Whitfield');
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const [width, height] of [
    [360, 740],
    [740, 360],
  ] as const)
    test(`the middle of a card belongs to the person at ${width} × ${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await openSample(page);
      const covered = await map(page)
        .locator('[data-person-id]')
        .evaluateAll(cards =>
          cards
            .filter(card => {
              const { left, top, width, height } = card.getBoundingClientRect();
              const hit = document.elementFromPoint(
                left + width / 2,
                top + height / 2
              );
              return !card.contains(hit);
            })
            .map(card => card.getAttribute('aria-label') ?? card.textContent)
        );
      expect(covered).toEqual([]);
    });
});
