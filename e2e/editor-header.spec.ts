import { openSample } from './open-map';
import { expect, test } from './test';

for (const width of [320, 360, 640, 768, 1024, 1280]) {
  test(`the header has room for the title and every action at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 740 });
    await openSample(page);
    // Leaves the longest text about the file, "Changed since the file of".
    await page.getByRole('button', { name: 'Save to file' }).click();
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save file' }).click();
    await downloading;
    await expect(page.getByRole('dialog')).toBeHidden();
    const title = page.getByLabel('Map title');
    await title.fill('Clara and family');
    await title.blur();

    const header = page.getByRole('banner');
    await expect(header.getByText(/^Changed since/)).toBeAttached();
    await expect(header.getByTestId('save-state')).toBeInViewport({ ratio: 1 });
    // A text field scrolls what it cannot show.
    expect(
      await title.evaluate(input => input.scrollWidth - input.clientWidth)
    ).toBeLessThanOrEqual(0);

    const actions = await header.locator('a, button').all();
    expect(actions).toHaveLength(6);
    for (const action of actions) {
      await expect(action).toBeInViewport({ ratio: 1 });
      const box = await action.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(width);
  });
}

test('every action in the header can be reached by keyboard at 360 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openSample(page);
  const header = page.getByRole('banner');
  const names = ['Groups', 'Save to file', 'Print', 'Undo', 'Redo'];
  await page.getByLabel('Map title').focus();
  for (const name of names) {
    await page.keyboard.press('Tab');
    await expect(header.getByRole('button', { name })).toBeFocused();
  }
});
