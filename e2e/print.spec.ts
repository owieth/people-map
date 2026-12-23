import type { Page } from '@playwright/test';
import { FIXTURES } from '../src/sample/fixtures';
import { createSampleMap } from '../src/sample/sample-map';
import { openDocument, openSample } from './open-map';
import { type PdfPage, readPdf } from './pdf';
import { expect, test } from './test';

const SAMPLE = createSampleMap('sample');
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
    await expect(page.getByText('It is made smaller to fit')).toBeVisible();
    const { text } = expectOnePage(await print(page), 297, 210);
    expect(text).toContain('Extra 0');
    expect(text).toContain('Extra 59');
  });
});

test('the dialog changes the page and prints what it shows', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.print = () => window.dispatchEvent(new Event('beforeprint'));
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
  await expect(sheet).toHaveCount(1);
  await page.emulateMedia({ media: 'print' });
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAttribute('width', '210mm');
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
  await expect(dialog).toContainText('A3 landscape');
});
