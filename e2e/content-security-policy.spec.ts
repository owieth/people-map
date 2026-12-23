import { expect, test } from '@playwright/test';

// The other browser tests fail on any console error, so together they show that
// the policy allows what the app needs. These show what it stops.

test('every exported page has the policy', async ({ request }) => {
  for (const path of ['/', '/404']) {
    const html = await (await request.get(path)).text();
    const [, policy] =
      /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html) ?? [];
    expect(policy).toContain("default-src 'none'");
    expect(policy).not.toMatch(/script-src[^;]*unsafe/);
    expect(policy).not.toMatch(/https?:|\*/);
  }
});

test('the page cannot reach another address or run injected code', async ({
  page,
}) => {
  const outside: string[] = [];
  await page.route('https://example.com/**', route => {
    outside.push(route.request().url());
    return route.abort();
  });
  await page.goto('/');
  await expect(page.getByLabel('Who is in the middle?')).toBeVisible();

  const stopped = await page.evaluate(async () => {
    const url = 'https://example.com/';
    const add = (tag: string, properties: object) =>
      document.body.append(
        Object.assign(document.createElement(tag), properties)
      );
    const attempts: Record<string, () => unknown> = {
      fetch: () => fetch(url).catch(() => undefined),
      beacon: () => navigator.sendBeacon(url, 'names'),
      image: () => add('img', { src: `${url}a.png` }),
      frame: () => add('iframe', { src: url }),
      script: () => add('script', { src: `${url}a.js` }),
      'inline script': () => add('script', { textContent: 'window.ran = 1' }),
      stylesheet: () => add('link', { rel: 'stylesheet', href: `${url}a.css` }),
      form: () => {
        add('form', { action: url, id: 'outside' });
        (document.getElementById('outside') as HTMLFormElement).submit();
      },
    };
    const directives: Record<string, string> = {};
    for (const [name, attempt] of Object.entries(attempts)) {
      directives[name] = await new Promise<string>(resolve => {
        const timer = setTimeout(() => resolve('nothing stopped it'), 2000);
        document.addEventListener(
          'securitypolicyviolation',
          event => {
            clearTimeout(timer);
            resolve(event.effectiveDirective);
          },
          { once: true }
        );
        attempt();
      });
    }
    return { directives, ran: 'ran' in window };
  });

  expect(stopped).toEqual({
    directives: {
      fetch: 'connect-src',
      beacon: 'connect-src',
      image: 'img-src',
      frame: 'frame-src',
      script: 'script-src-elem',
      'inline script': 'script-src-elem',
      stylesheet: 'style-src-elem',
      form: 'form-action',
    },
    ran: false,
  });
  expect(outside).toEqual([]);
});
