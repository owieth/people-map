import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  type BrowserContext,
  type ConsoleMessage,
  type Page,
  type Request,
  test as base,
} from '@playwright/test';

/**
 * Collects everything a browser would send to another address, and everything
 * the content security policy stopped. Three sources, because none sees it all:
 * the events of the browser, reports from inside the page, and a proxy that gets
 * all traffic that is not for this computer.
 */
export const test = base.extend<{
  outsideProxy: { readonly url: string; readonly received: string[] };
  /** One line for each problem. Empty while the app keeps to itself. */
  problems: readonly string[];
}>({
  // Playwright reads the fixtures a function needs from its first parameter.
  outsideProxy: async ({}, provide) => {
    const received: string[] = [];
    const server = createServer((request, response) => {
      received.push(`${request.method} ${request.url}`);
      response.writeHead(502).end();
    });
    // For https and WebSocket, which ask the proxy for a tunnel.
    server.on('connect', (request, socket) => {
      received.push(`CONNECT ${request.url}`);
      socket.on('error', () => socket.destroy());
      socket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
    });
    await new Promise<void>(resolve => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const { port } = server.address() as AddressInfo;
    await provide({ url: `http://127.0.0.1:${port}`, received });
    server.closeAllConnections();
    server.close();
  },

  proxy: async ({ outsideProxy }, provide) => {
    await provide({ server: outsideProxy.url, bypass: 'localhost' });
  },

  problems: async (
    { context, page, baseURL, outsideProxy },
    provide,
    testInfo
  ) => {
    const problems = outsideProxy.received;
    await watchContext(context, `${baseURL}/`, problem =>
      problems.push(problem)
    );
    // The first page is already open.
    context.on('page', opened => {
      if (opened !== page) problems.push(`New window: ${opened.url()}`);
    });
    page.on('websocket', socket => problems.push(`WebSocket: ${socket.url()}`));
    page.on('worker', worker => problems.push(`Worker: ${worker.url()}`));
    page.on('framenavigated', frame => {
      const isOwn = frame.url().startsWith(`${baseURL}/`);
      if (!isOwn && frame.url() !== 'about:blank')
        problems.push(`Navigation: ${frame.url()}`);
    });
    await provide(problems);
    // A blocked request can also show as a step that never ends.
    if (testInfo.status !== testInfo.expectedStatus)
      await testInfo.attach('problems', { body: problems.join('\n') });
  },
});

async function watchContext(
  context: BrowserContext,
  ownAddress: string,
  report: (problem: string) => void
): Promise<void> {
  const isLocal = (url: string) =>
    url.startsWith(ownAddress) ||
    url.startsWith(`blob:${ownAddress}`) ||
    url.startsWith('data:');

  context.on('request', (request: Request) => {
    if (!isLocal(request.url())) report(`Request: ${request.url()}`);
    // The app's files are only ever read. Next.js asks for some with HEAD.
    else if (!['GET', 'HEAD'].includes(request.method()))
      report(`${request.method()} request: ${request.url()}`);
  });
  context.on('response', response => {
    if (response.status() >= 400)
      report(`Status ${response.status()}: ${response.url()}`);
  });
  context.on('console', (message: ConsoleMessage) => {
    if (['error', 'warning'].includes(message.type()))
      report(`Console: ${message.text()}`);
  });
  context.on('weberror', error => report(`Error: ${error.error().message}`));

  await context.exposeFunction('reportTraffic', report);
  await context.addInitScript(() => {
    const send = (problem: string) =>
      void (
        window as unknown as { reportTraffic: (text: string) => void }
      ).reportTraffic(problem);
    document.addEventListener('securitypolicyviolation', event =>
      send(`Policy ${event.effectiveDirective}: ${event.blockedURI}`)
    );
    // These use no HTTP that the proxy or the events above would show.
    for (const name of [
      'RTCPeerConnection',
      'webkitRTCPeerConnection',
      'SharedWorker',
      'WebTransport',
    ]) {
      const original: unknown = Reflect.get(window, name);
      if (typeof original !== 'function') continue;
      const watched = new Proxy(original, {
        construct(target, options: unknown[]) {
          send(`${name}: ${JSON.stringify(options)}`);
          return Reflect.construct(target, options) as object;
        },
      });
      Reflect.set(window, name, watched);
    }
    // An empty page has none.
    if ('serviceWorker' in navigator) {
      const { serviceWorker } = navigator;
      const register = serviceWorker.register.bind(serviceWorker);
      serviceWorker.register = (url, options) => {
        send(`Service worker: ${url}`);
        return register(url, options);
      };
    }
    // Hints such as `preconnect` and `dns-prefetch` need no request.
    new MutationObserver(changes => {
      for (const node of changes.flatMap(change => [...change.addedNodes])) {
        const isLink = node instanceof HTMLLinkElement;
        if (isLink && new URL(node.href).origin !== location.origin)
          send(`Link ${node.rel}: ${node.href}`);
      }
    }).observe(document, { childList: true, subtree: true });
  });
}

/** Pages can send something as they close, which arrives a moment later. */
export async function leave(page: Page): Promise<void> {
  await page.goto('about:blank');
  await page.waitForTimeout(500);
}

export { expect } from '@playwright/test';
