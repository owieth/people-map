import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, leave, test } from './traffic';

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
    await leave(page);
  });

  expect(problems).toEqual([]);
});

interface Channel {
  /** Sends something to an address with the name of the channel. */
  readonly send: (url: string) => unknown;
  /** The directive that stops it. Without one, the policy lets it through. */
  readonly directive?: string;
  /** What shows it without the policy, when that is not the address. */
  readonly sign?: string;
  /** Not every browser has it. */
  readonly needs?: string;
}

const CHANNELS: Readonly<Record<string, Channel>> = {
  fetch: {
    send: url => void fetch(url).catch(() => undefined),
    directive: 'connect-src',
  },
  xhr: {
    send: url => {
      const request = new XMLHttpRequest();
      request.open('POST', url);
      request.send('names');
    },
    directive: 'connect-src',
  },
  beacon: {
    send: url => navigator.sendBeacon(url, 'names'),
    directive: 'connect-src',
  },
  closing: {
    send: url => {
      window.addEventListener('pagehide', () =>
        navigator.sendBeacon(url, 'names')
      );
    },
  },
  events: {
    send: url => void new EventSource(url),
    directive: 'connect-src',
  },
  websocket: {
    send: url => void new WebSocket(url.replace('http', 'ws')),
    directive: 'connect-src',
  },
  webtransport: {
    send: url => {
      const { ready, closed } = new WebTransport(url.replace('http', 'https'));
      for (const promise of [ready, closed]) promise.catch(() => undefined);
    },
    directive: 'connect-src',
    needs: 'WebTransport',
  },
  ping: {
    send: url => {
      const link = document.createElement('a');
      Object.assign(link, { href: '#', ping: url });
      document.body.append(link);
      link.click();
    },
    directive: 'connect-src',
  },
  image: {
    send: url => {
      new Image().src = url;
    },
    directive: 'img-src',
  },
  background: {
    send: url => {
      document.body.style.backgroundImage = `url(${url})`;
    },
    directive: 'img-src',
  },
  font: {
    send: url =>
      void new FontFace('Outside', `url(${url})`).load().catch(() => null),
    directive: 'font-src',
  },
  stylesheet: {
    send: url => {
      const link = document.createElement('link');
      document.head.append(
        Object.assign(link, { rel: 'stylesheet', href: url })
      );
    },
    directive: 'style-src-elem',
  },
  script: {
    send: url => {
      const script = document.createElement('script');
      document.head.append(Object.assign(script, { src: url }));
    },
    directive: 'script-src-elem',
  },
  media: {
    send: url => {
      const audio = new Audio(url);
      audio.preload = 'auto';
      audio.load();
    },
    directive: 'media-src',
  },
  frame: {
    send: url => {
      const frame = document.createElement('iframe');
      document.body.append(Object.assign(frame, { src: url }));
    },
    directive: 'frame-src',
  },
  form: {
    send: url => {
      const form = document.createElement('form');
      Object.assign(form, { method: 'post', action: url });
      document.body.append(form);
      form.submit();
    },
    directive: 'form-action',
  },
  worker: {
    send: () => void new Worker(URL.createObjectURL(new Blob(['1']))),
    directive: 'worker-src',
    sign: 'Worker: blob:',
  },
  'shared worker': {
    send: () => void new SharedWorker('/shared.js'),
    directive: 'worker-src',
    sign: 'SharedWorker: ["/shared.js"]',
    needs: 'SharedWorker',
  },
  'service worker': {
    send: () =>
      void navigator.serviceWorker.register('/service.js').catch(() => null),
    directive: 'worker-src',
    sign: 'Service worker: /service.js',
  },
  webrtc: {
    send: url => {
      const { hostname } = new URL(url);
      new RTCPeerConnection({ iceServers: [{ urls: `stun:${hostname}` }] });
    },
    needs: 'RTCPeerConnection',
  },
  preconnect: {
    send: url => {
      const link = document.createElement('link');
      document.head.append(
        Object.assign(link, { rel: 'preconnect', href: url })
      );
    },
  },
  dns: {
    send: url => {
      const link = document.createElement('link');
      document.head.append(
        Object.assign(link, { rel: 'dns-prefetch', href: url })
      );
    },
  },
  window: { send: url => void window.open(url) },
  navigation: {
    send: url => {
      location.href = url;
    },
  },
};

for (const bypassCSP of [false, true]) {
  test.describe(bypassCSP ? 'without the policy' : 'with the policy', () => {
    test.use({ bypassCSP });

    for (const [name, channel] of Object.entries(CHANNELS)) {
      const { send, directive, sign, needs } = channel;
      test(`notices: ${name}`, async ({ page, browserName, problems }) => {
        test.skip(
          name === 'closing' && !bypassCSP,
          'The policy stops it, and a closed page reports nothing.'
        );
        test.skip(
          name === 'worker' && bypassCSP && browserName === 'webkit',
          'WebKit keeps this part of the policy.'
        );
        await page.goto('/');
        await expect(page.getByLabel('Who is in the middle?')).toBeVisible();
        const isMissing = await page.evaluate(
          needs => needs !== undefined && !(needs in window),
          needs
        );
        test.skip(isMissing, `This browser has no ${needs}.`);
        expect(problems).toEqual([]);
        // Leaving the page or a blocked call can throw.
        await page
          .evaluate(send, `http://${name}.example/`)
          .catch(() => undefined);
        if (name === 'closing') await leave(page);
        const expected =
          directive && !bypassCSP
            ? `Policy ${directive}: `
            : (sign ?? `${name}.example`);
        const found = () =>
          problems.filter(problem => !problem.startsWith('Console: '));
        await expect.poll(() => found().join('\n')).toContain(expected);
      });
    }
  });
}
