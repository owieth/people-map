import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

/** Every test fails on a console error or warning, or a request to another address. */
export const test = base.extend<{ quietPage: void }>({
  quietPage: [
    async ({ page, baseURL }, use) => {
      const problems: string[] = [];
      page.on('console', message => {
        // The trace recorder fetches the photos on the page for its snapshots.
        if (message.text().startsWith("Connecting to 'blob:")) return;
        if (['error', 'warning'].includes(message.type()))
          problems.push(message.text());
      });
      page.on('pageerror', error => problems.push(error.message));
      page.on('request', request => {
        const { protocol } = new URL(request.url());
        if (['blob:', 'data:'].includes(protocol)) return;
        if (!request.url().startsWith(`${baseURL}/`))
          problems.push(`Outside request: ${request.url()}`);
      });
      await use();
      base.expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
