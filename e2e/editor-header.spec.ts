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
    const fileStatus = header.getByText(/^Changed since/);
    if (width >= 1280) await expect(fileStatus).toBeInViewport({ ratio: 1 });
    // Only for screen readers.
    else expect((await fileStatus.boundingBox())?.width).toBeLessThan(2);
    const output = header.getByRole('group', { name: 'Save and print' });
    await expect(output.getByRole('button')).toHaveCount(2);
    await expect(header.getByTestId('save-state')).toBeInViewport({ ratio: 1 });
    // A text field scrolls what it cannot show.
    expect(
      await title.evaluate(input => input.scrollWidth - input.clientWidth)
    ).toBeLessThanOrEqual(0);

    const actions = await header.locator('a, button').all();
    expect(actions).toHaveLength(6);
    const boxes: { x: number; y: number; width: number; height: number }[] = [];
    for (const item of [title, ...actions]) {
      await expect(item).toBeInViewport({ ratio: 1 });
      const box = await item.boundingBox();
      if (!box) throw new Error('Not on screen');
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      boxes.push(box);
    }
    const overlaps = boxes.flatMap((a, index) =>
      boxes
        .slice(index + 1)
        .filter(
          b =>
            a.x < b.x + b.width &&
            b.x < a.x + a.width &&
            a.y < b.y + b.height &&
            b.y < a.y + a.height
        )
    );
    expect(overlaps).toEqual([]);
    const rows = new Set(boxes.map(({ y, height }) => y + height / 2));
    expect(rows.size).toBe(width < 1024 ? 2 : 1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(width);
  });
}

test('large text wraps instead of leaving the screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openSample(page);
  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  for (const name of ['Undo', 'Redo'])
    await expect(page.getByRole('button', { name })).toBeInViewport({
      ratio: 1,
    });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360
  );
});

test('every action in the header can be reached by keyboard at 360 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openSample(page);
  const header = page.getByRole('banner');
  const names = ['Groups', 'Save to file', 'Print', 'Undo', 'Redo'];
  await header.getByRole('link', { name: 'All maps' }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Map title')).toBeFocused();
  for (const name of names) {
    await page.keyboard.press('Tab');
    await expect(header.getByRole('button', { name })).toBeFocused();
  }
});
