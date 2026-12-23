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
    const attempts = [
      () => fetch(`${url}fetch`).catch(() => undefined),
      () => navigator.sendBeacon(`${url}beacon`, 'names'),
      () => add('img', { src: `${url}image` }),
      () => add('iframe', { src: `${url}frame` }),
      () => add('script', { src: `${url}script` }),
      () => add('script', { textContent: 'window.ran = 1' }),
      () => add('link', { rel: 'stylesheet', href: `${url}stylesheet` }),
      () => new Worker('/worker'),
      () => {
        add('form', { action: `${url}form`, id: 'outside' });
        (document.getElementById('outside') as HTMLFormElement).submit();
      },
    ];
    const directives: string[] = [];
    document.addEventListener('securitypolicyviolation', event =>
      directives.push(event.effectiveDirective)
    );
    for (const attempt of attempts) {
      try {
        attempt();
      } catch {
        // Some browsers also throw.
      }
    }
    const deadline = Date.now() + 5000;
    while (directives.length < attempts.length && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    return { directives: directives.sort(), ran: 'ran' in window };
  });

  expect(stopped).toEqual({
    directives: [
      'connect-src', // fetch
      'connect-src', // beacon
      'form-action',
      'frame-src',
      'img-src',
      'script-src-elem', // file
      'script-src-elem', // inline
      'style-src-elem',
      'worker-src',
    ],
    ran: false,
  });
  expect(outside).toEqual([]);
});
