import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './traffic';

// The recorder makes requests of its own.
test.use({ trace: 'off' });

const PHOTO = 'e2e/fixtures/gps-and-rotated.jpg';

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
const card = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}`) });
const photos = (page: Page) => page.locator('#map [data-person-id] image');

async function add(page: Page, label: string, names: readonly string[]) {
  await button(page, `Add ${label}`).click();
  for (const name of names) {
    await page.keyboard.type(name);
    await page.keyboard.press('Enter');
  }
  await page.keyboard.press('Escape');
}

async function choose(page: Page, name: string, file: string): Promise<void> {
  const choosing = page.waitForEvent('filechooser');
  await button(page, name).click();
  await (await choosing).setFiles(file);
}

async function download(page: Page, name: string): Promise<string> {
  const downloading = page.waitForEvent('download');
  await page.getByRole('dialog').getByRole('button', { name }).click();
  const path = await (await downloading).path();
  await expect(page.getByRole('dialog')).toBeHidden();
  return path;
}

test('making, printing, exporting and importing a map sends nothing', async ({
  page,
  browserName,
  problems,
}) => {
  await page.addInitScript(() => {
    // No print window opens in a test. The browser announces printing like this.
    window.print = () => {
      window.dispatchEvent(new Event('beforeprint'));
      document.documentElement.dataset.printed = '';
    };
  });

  await test.step('create a map', async () => {
    await page.goto('/');
    await page.getByLabel('Who is in the middle?').fill('Robin');
    await button(page, 'Create map').click();
    await expect(card(page, 'Robin')).toBeVisible();
  });

  await test.step('add people', async () => {
    await add(page, 'mother of Robin', ['Alex Example']);
    await add(page, 'sibling of Robin', ['Kim Example']);
    await add(page, 'group', ['Choir', 'Sam Example']);
    for (const name of ['Alex', 'Kim', 'Sam'])
      await expect(card(page, `${name} Example`)).toBeVisible();
  });

  await test.step('add a photo', async () => {
    await card(page, 'Robin').click();
    await choose(page, 'Add photo', PHOTO);
    await button(page, 'Use photo').click();
    await expect(photos(page)).toHaveCount(1);
    await button(page, 'Close details').click();
  });

  await test.step('print', async () => {
    await button(page, 'Print or image').click();
    await button(page, 'Print').click();
    await expect(page.locator('html')).toHaveAttribute('data-printed');
    await expect(page.locator('[data-print-sheet] image')).toHaveCount(1);
    // The only browser that can really print here.
    if (browserName === 'chromium') await page.pdf();
  });

  await test.step('save as PNG', async () => {
    const image = await readFile(await download(page, 'Save image'));
    expect(image.subarray(1, 4).toString()).toBe('PNG');
  });

  const file = await test.step('save to a file', async () => {
    await expect(page.getByTestId('save-state')).toHaveText('Saved');
    await button(page, 'Save to file').click();
    return download(page, 'Save file');
  });

  await test.step('delete everything and import the file', async () => {
    await page.getByRole('link', { name: 'All maps' }).click();
    await button(page, 'Delete all local data').click();
    await button(page, 'Delete everything').click();
    await expect(page.getByText('No maps yet.')).toBeVisible();
    await choose(page, 'Import a file', file);
    for (const name of ['Robin', 'Alex Example', 'Kim Example', 'Sam Example'])
      await expect(card(page, name)).toBeVisible();
    await expect(photos(page)).toHaveCount(1);
  });

  await test.step('open the sample and leave', async () => {
    await page.getByRole('link', { name: 'All maps' }).click();
    await button(page, 'Open the sample map').click();
    await expect(photos(page)).toHaveCount(24);
    // Pages can still send something when they close.
    await page.goto('about:blank');
  });

  expect(problems).toEqual([]);
});

/** Every way a page has to send something, each to an address with its name. */
const CHANNELS: Readonly<Record<string, (url: string) => unknown>> = {
  fetch: url => fetch(url).catch(() => undefined),
  request: url => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.send('names');
  },
  beacon: url => navigator.sendBeacon(url, 'names'),
  events: url => new EventSource(url),
  websocket: url => new WebSocket(url.replace('http', 'ws')),
  webrtc: url =>
    new RTCPeerConnection({
      iceServers: [{ urls: `stun:${new URL(url).hostname}` }],
    }),
  image: url => {
    new Image().src = url;
  },
  background: url => {
    document.body.style.backgroundImage = `url(${url})`;
  },
  font: url => new FontFace('Outside', `url(${url})`).load().catch(() => null),
  stylesheet: url =>
    document.head.append(
      Object.assign(document.createElement('link'), {
        rel: 'stylesheet',
        href: url,
      })
    ),
  script: url =>
    document.head.append(
      Object.assign(document.createElement('script'), { src: url })
    ),
  media: url => {
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.load();
  },
  frame: url =>
    document.body.append(
      Object.assign(document.createElement('iframe'), { src: url })
    ),
  worker: () => new Worker('/worker.js'),
  form: url => {
    const form = document.createElement('form');
    Object.assign(form, { method: 'post', action: url });
    document.body.append(form);
    form.submit();
  },
  window: url => {
    window.open(url);
  },
  navigation: url => {
    location.href = url;
  },
};

for (const bypassCSP of [false, true]) {
  test.describe(bypassCSP ? 'without the policy' : 'with the policy', () => {
    test.use({ bypassCSP });

    test('nothing a page sends goes unnoticed', async ({ page, problems }) => {
      for (const [name, send] of Object.entries(CHANNELS)) {
        // The last attempt may still be leading the page elsewhere.
        await expect(() => page.goto('/')).toPass();
        await expect(page.getByLabel('Who is in the middle?')).toBeVisible();
        const before = problems.length;
        await page
          .evaluate(send, `http://${name}.example/`)
          // Leaving the page or a blocked call.
          .catch(() => undefined);
        await expect
          .poll(() => problems.slice(before).join('\n'), { message: name })
          .toContain(name);
      }
    });
  });
}
