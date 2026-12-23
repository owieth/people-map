import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { openSample } from './open-map';
import { expect, test } from './test';

const PHOTO = 'e2e/fixtures/gps-and-rotated.jpg';

const SIZES = [
  { name: 'a very small phone', width: 320, height: 568, isTouch: true },
  { name: 'an upright phone', width: 360, height: 740, isTouch: true },
  { name: 'a phone on its side', width: 740, height: 360, isTouch: true },
  { name: 'a tablet', width: 768, height: 1024, isTouch: true },
  { name: 'a computer', width: 1280, height: 800, isTouch: false },
];

/** Controls a finger can miss, and fields that make an iPhone zoom in. */
function findTouchProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const dialog = document.querySelector('[role=dialog], [role=alertdialog]');
    const controls = (dialog ?? document).querySelectorAll<HTMLElement>(
      'a, button, input, select, textarea, [role=checkbox], [role=radio], [role=slider]'
    );
    return [...controls].flatMap(control => {
      // Hidden behind a drawn control, or behind the button that opens files.
      if (control.matches('[aria-hidden=true], [type=file], [type=range]'))
        return [];
      const area = control.closest('label') ?? control;
      let { width, height } = area.getBoundingClientRect();
      if (width === 0) return [];
      const spread = control.querySelector('span[aria-hidden].absolute');
      if (spread) ({ width, height } = spread.getBoundingClientRect());
      const extra = getComputedStyle(control, '::before');
      if (extra.position === 'absolute' && extra.content !== 'none') {
        width = parseFloat(extra.width);
        height = parseFloat(extra.height);
      }
      const name = control.getAttribute('aria-label') ?? control.innerText;
      const label = `${control.tagName} ${name || area.textContent}`.trim();
      const problems = [];
      if (width < 43.5 || height < 43.5)
        problems.push(`${label}: ${Math.round(width)} × ${Math.round(height)}`);
      if (
        control.matches('input, select, textarea') &&
        parseFloat(getComputedStyle(control).fontSize) < 16
      )
        problems.push(`${label}: text below 16 px`);
      return problems;
    });
  });
}

for (const { name, width, height, isTouch } of SIZES) {
  test.describe(`on ${name}`, () => {
    test.use({
      viewport: { width, height },
      hasTouch: isTouch,
      isMobile: isTouch,
    });

    const press = (target: Locator) =>
      isTouch ? target.tap() : target.click();

    async function check(page: Page, screen: string): Promise<void> {
      await test.step(screen, async () => {
        const { violations } = await new AxeBuilder({ page })
          // Base UI gives these a button role on purpose, for VoiceOver in Safari.
          .exclude('[data-base-ui-focus-guard]')
          .analyze();
        expect
          .soft(
            violations.map(({ id, nodes }) => [id, nodes[0]?.html]),
            `accessibility of ${screen}`
          )
          .toEqual([]);
        expect
          .soft(
            await page.evaluate(
              () => document.documentElement.scrollWidth - window.innerWidth
            ),
            `sideways overflow of ${screen}`
          )
          .toBeLessThanOrEqual(0);
        if (isTouch)
          expect
            .soft(await findTouchProblems(page), `touch in ${screen}`)
            .toEqual([]);
        const dialog = page.locator('[role=dialog], [role=alertdialog]');
        if (await dialog.count()) {
          await expect.soft(dialog, `${screen} fits`).toBeInViewport({
            ratio: 1,
          });
          expect
            .soft(
              await dialog.evaluate(box => box.scrollWidth - box.clientWidth),
              `sideways overflow inside ${screen}`
            )
            .toBeLessThanOrEqual(0);
        }
      });
    }

    const button = (page: Page, label: string | RegExp) =>
      page.getByRole('button', { name: label });

    async function cancel(page: Page) {
      await page.keyboard.press('Escape');
      await expect(
        page.locator('[role=dialog], [role=alertdialog]')
      ).toBeHidden();
    }

    test('the start screen and its dialogs', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByText('No maps yet.')).toBeVisible();
      await check(page, 'the empty start screen');
      await press(button(page, 'Create map'));
      await check(page, 'a missing name');
      await openSample(page);
      await page.goto('/');
      await expect(button(page, /^Rename/)).toBeVisible();
      await check(page, 'the list of maps');
      await press(button(page, /^Rename/));
      await check(page, 'renaming a map');
      await cancel(page);
      await press(button(page, /^Delete Clara/));
      await check(page, 'deleting a map');
      await cancel(page);
      await press(button(page, 'Delete all local data'));
      await check(page, 'deleting everything');
      await page.goto('/?map=unknown');
      await expect(page.getByText('This map did not open')).toBeVisible();
      await check(page, 'a map that does not open');
    });

    test('the editor and its panels', async ({ page }) => {
      await openSample(page);
      await check(page, 'the map');
      const map = page.getByRole('main', { name: 'Map' });
      const details = page.getByRole('complementary', { name: 'Details' });

      await press(map.getByRole('button', { name: /^Hannah Whitfield/ }));
      await expect(details).toBeVisible();
      await check(page, 'the details of a person');
      await details.getByLabel('Name', { exact: true }).fill('');
      await details.getByLabel('Day').fill('99');
      await check(page, 'invalid details');
      await press(details.getByRole('button', { name: 'Add link' }));
      await check(page, 'a link without a person');
      await press(details.getByRole('button', { name: 'Delete this person' }));
      await check(page, 'deleting a person');
      await cancel(page);

      await press(page.getByRole('button', { name: 'Groups', exact: true }));
      await check(page, 'the groups');
      await press(details.getByRole('button', { name: /^Delete/ }).first());
      await check(page, 'deleting a group');
      await cancel(page);
      await press(button(page, 'Close details'));

      await press(button(page, 'Add group'));
      await check(page, 'adding a group on the map');
      await page.keyboard.press('Escape');

      await page.evaluate(() => {
        IDBObjectStore.prototype.put = () => {
          throw new DOMException('Full', 'QuotaExceededError');
        };
      });
      await page.getByLabel('Map title').fill('Family');
      await expect(page.getByTestId('save-state')).toHaveText('Not saved');
      await check(page, 'a failed save');
    });

    test('saving, printing and photos', async ({ page }) => {
      await openSample(page);
      await press(button(page, 'Save to file'));
      await check(page, 'saving to a file');
      await cancel(page);
      await press(button(page, 'Print or image'));
      await check(page, 'printing');
      await cancel(page);

      const map = page.getByRole('main', { name: 'Map' });
      await press(map.getByRole('button', { name: /^Hannah Whitfield/ }));
      const choosing = page.waitForEvent('filechooser');
      await press(button(page, 'Change photo'));
      await (await choosing).setFiles(PHOTO);
      await expect(
        page.getByRole('application', { name: 'Position of the photo' })
      ).toBeVisible();
      await expect(
        page.getByRole('application', { name: 'Position of the photo' })
      ).toBeInViewport({ ratio: 1 });
      await expect(button(page, 'Use photo')).toBeInViewport({ ratio: 1 });
      await check(page, 'cropping a photo');
      await press(button(page, 'Use photo'));
      await expect(page.getByRole('dialog')).toBeHidden();
    });
  });
}
