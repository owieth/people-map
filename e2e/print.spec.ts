import type { Page } from '@playwright/test';
import { layoutMap, textMeasurer } from '../src/layout';
import { deriveRelationshipLabels } from '../src/relationships';
import { createLongRow } from '../src/layout/testing';
import { FIXTURES } from '../src/sample/fixtures';
import { createSampleMap } from '../src/sample/sample-map';
import { openDocument, openSample } from './open-map';
import { type PdfPage, readPdf } from './pdf';
import { expect, test } from './test';

const SAMPLE = createSampleMap('sample');
const LAYOUT = layoutMap({
  document: SAMPLE,
  labels: deriveRelationshipLabels(SAMPLE),
  measurer: textMeasurer,
});
const FONTS = ['SourceSans3-Regular', 'SourceSerif4SmText-Semibold'];

/** Like printing from the browser's menu, with its paper set to the wrong size. */
async function print(page: Page): Promise<readonly PdfPage[]> {
  return readPdf(await page.pdf({ format: 'Letter', preferCSSPageSize: true }));
}

function expectOnePage(
  pages: readonly PdfPage[],
  widthMm: number,
  heightMm: number
): PdfPage {
  expect(pages).toHaveLength(1);
  const [page] = pages;
  // Browsers round to whole points or pixels.
  expect(Math.abs(page.widthMm - widthMm)).toBeLessThan(0.4);
  expect(Math.abs(page.heightMm - heightMm)).toBeLessThan(0.4);
  for (const word of ['Undo', 'Save to file', 'All maps', 'Close', '100%'])
    expect(page.text).not.toContain(word);
  return page;
}

const openDialog = (page: Page) =>
  page.getByRole('button', { name: 'Print or image' }).click();

test.describe('as a PDF', () => {
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'Only Chromium makes PDFs without a print window.'
  );

  test('the sample is one A3 landscape page with text and photos', async ({
    page,
  }) => {
    await openSample(page);
    const sheet = expectOnePage(await print(page), 420, 297);
    const letters = (text: string) => text.replace(/\s/g, '');
    for (const person of SAMPLE.people)
      expect(letters(sheet.text)).toContain(letters(person.name));
    expect(sheet.fonts).toEqual(expect.arrayContaining(FONTS));
    // At its true size, 1 point in the layout is 1 point on paper.
    let checkedCount = 0;
    for (const { name, lines } of LAYOUT.cards) {
      const [line] = lines;
      const piece = sheet.pieces.find(({ text }) => text === line.text);
      // Some names come in parts, because of ligatures.
      if (!piece) continue;
      checkedCount += 1;
      const left = line.x - textMeasurer.width(line.text, line.style) / 2;
      expect(Math.abs(piece.size - line.style.size), name).toBeLessThan(0.1);
      // Kerning makes a line a little narrower than measured.
      expect(Math.abs(piece.x - left), name).toBeLessThan(3);
      expect(Math.abs(piece.baseline - line.baseline), name).toBeLessThan(1);
    }
    expect(checkedCount).toBeGreaterThan(10);
    expect(sheet.imageCount).toBe(
      SAMPLE.people.filter(({ photoId }) => photoId).length
    );
  });

  test('sixty people are one page on A3 and on A4', async ({ page }) => {
    await openDocument(page, FIXTURES.sixtyPeople);
    const large = expectOnePage(await print(page), 420, 297);
    expect(large.fonts).toEqual(expect.arrayContaining(FONTS));

    await openDialog(page);
    await page.getByRole('radio', { name: 'A4' }).click();
    // Printed at once: the sheet must not wait for the screen.
    expectOnePage(await print(page), 297, 210);
    await page.getByRole('radio', { name: 'Portrait' }).click();
    expectOnePage(await print(page), 210, 297);
  });

  test('a map that is too large is still one page', async ({ page }) => {
    const { sixtyPeople } = FIXTURES;
    await openDocument(page, {
      ...sixtyPeople,
      page: { ...sixtyPeople.page, paper: 'a4' },
      people: [
        ...sixtyPeople.people,
        ...Array.from({ length: 60 }, (_, index) => ({
          id: `extra-${index}`,
          name: `Extra ${index}`,
          order: 100 + index,
        })),
      ],
    });
    await openDialog(page);
    await expect(page.getByRole('dialog')).toContainText(
      'Printed names would be smaller than 7 pt'
    );
    const { text } = expectOnePage(await print(page), 297, 210);
    expect(text).toContain('Extra 0');
    expect(text).toContain('Extra 59');
  });
});

test('the dialog offers what makes a map fit that is too large', async ({
  page,
  browserName,
}) => {
  const map = createLongRow(8);
  await openDocument(page, map);
  await openDialog(page);
  const status = page.getByRole('dialog').getByRole('status');
  await expect(status).toContainText(
    'Printed names would be smaller than 7 pt'
  );
  await expect(status.getByRole('button')).toHaveText([
    'Turn the page sideways',
    'Use A3 paper',
  ]);
  await status.getByRole('button', { name: 'Turn the page sideways' }).click();
  await expect(page.getByRole('radio', { name: 'Landscape' })).toBeChecked();
  await expect(status).toHaveText('Everything fits on the page now.');
  await expect(status).toBeFocused();
  if (browserName !== 'chromium') return;
  const [sheet] = await print(page);
  const words = new Set(map.people.flatMap(({ name }) => name.split(' ')));
  const names = sheet.pieces.filter(({ text }) =>
    text.split(' ').every(word => words.has(word))
  );
  expect(names).toHaveLength(map.people.length);
  expect(Math.min(...names.map(({ size }) => size))).toBeGreaterThan(6.99);
});

test('the dialog changes the page and prints what it shows', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const { decode } = HTMLImageElement.prototype;
    let pending = 0;
    HTMLImageElement.prototype.decode = async function () {
      pending += 1;
      await decode.call(this);
      await new Promise(resolve => setTimeout(resolve, 100));
      pending -= 1;
    };
    window.print = () => {
      window.dispatchEvent(new Event('beforeprint'));
      // The photos have to be there first.
      document.documentElement.dataset.printed = `${pending} photos pending`;
    };
  });
  await openSample(page);
  await openDialog(page);
  const dialog = page.getByRole('dialog', {
    name: 'Print or save as an image',
  });
  await expect(dialog).toContainText('A3 landscape');
  await expect(dialog).toContainText('details and photos of other people');

  await dialog.getByRole('radio', { name: 'A4' }).click();
  await dialog.getByRole('radio', { name: 'Portrait' }).click();
  await dialog.getByRole('checkbox', { name: 'Job' }).click();
  await expect(dialog).toContainText('A4 portrait');
  await dialog.getByRole('button', { name: 'Print', exact: true }).click();

  const sheet = page.locator('[data-print-sheet] svg');
  await expect(page.locator('html')).toHaveAttribute(
    'data-printed',
    '0 photos pending'
  );
  await page.emulateMedia({ media: 'print' });
  await expect(sheet).toBeVisible();
  const size = await sheet.boundingBox();
  expect((size?.width ?? 0) / (size?.height ?? 1)).toBeCloseTo(210 / 297, 2);
  await expect(sheet.locator('> rect').first()).toHaveAttribute(
    'fill',
    '#ffffff'
  );
  await expect(sheet.getByText('Clara')).toBeVisible();
  await expect(sheet.locator('image').first()).toHaveAttribute(
    'href',
    /^blob:/
  );
  await expect(sheet.getByText('Landscape architect')).toBeHidden();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#map')).toBeHidden();

  await page.emulateMedia({ media: 'screen' });
  await expect(sheet).toBeHidden();
  await dialog.getByRole('button', { name: 'Close' }).click();
  const undo = page.getByRole('button', { name: 'Undo' });
  for (let count = 0; count < 3; count += 1) await undo.click();
  await expect(undo).toBeDisabled();
  await openDialog(page);
  await dialog.getByRole('radio', { name: 'A4' }).click();
  await expect(dialog).toContainText('A4 landscape');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(dialog).toContainText('A3 landscape');
});

test('a browser that ignores the page size still prints the whole map', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Only Chromium makes PDFs.');
  await openSample(page);
  // Draws the sheet, then takes its page rule away.
  await page.pdf();
  await page.evaluate(() => {
    const sheet = document.querySelector('[data-print-sheet] style');
    if (!sheet) throw new Error('No sheet');
    const rules = sheet.textContent.replace(/@page[^}]*\}/, '');
    window.addEventListener('beforeprint', () => {
      const style = document.querySelector('[data-print-sheet] style');
      if (style) style.textContent = rules;
    });
  });
  for (const [width, height, margin] of [
    ['420mm', '297mm', '10mm'],
    ['297mm', '210mm', '10mm'],
    ['210mm', '297mm', '0mm'],
  ]) {
    const pages = await readPdf(
      await page.pdf({
        width,
        height,
        margin: { top: margin, right: margin, bottom: margin, left: margin },
      })
    );
    expect(pages).toHaveLength(1);
    expect(pages[0].text).toContain('Benjamin Turner');
    expect(pages[0].imageCount).toBe(24);
  }
});
