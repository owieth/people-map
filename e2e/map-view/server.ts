import { readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { compile } from 'tailwindcss';
import { createViteServer } from 'vitest/node';

const ROOT = resolve(__dirname, '../..');
const PAGE = '/e2e/map-view/';
const resolvePackage = createRequire(__filename).resolve;

async function compileStyles(): Promise<string> {
  const { build } = await compile(
    await readFile(join(__dirname, 'fonts-and-theme.css'), 'utf8'),
    {
      base: __dirname,
      loadStylesheet: async (id, base) => {
        const path = id.startsWith('.')
          ? resolve(base, id)
          : resolvePackage(`${id}/index.css`);
        const content = await readFile(path, 'utf8');
        return { path, base: dirname(path), content };
      },
    }
  );
  const sources = await Promise.all(
    ['map-view', 'map-anchor', 'zoom-controls'].map(name =>
      readFile(join(ROOT, `src/map-view/${name}.tsx`), 'utf8')
    )
  );
  const page = await readFile(join(__dirname, 'index.html'), 'utf8');
  // Tailwind ignores every word that is not one of its classes.
  return build([...sources, page].join(' ').split(/[\s"'`]+/));
}

/**
 * Serves the map view on its own, so real browsers can test it without a test
 * page in the app. Vite is part of Vitest.
 */
export async function startHarness() {
  const styles = await compileStyles();
  // One per worker, so that parallel runs do not overwrite each other's files.
  const cacheDir = join(ROOT, `node_modules/.vite-map-view-${process.pid}`);
  const server = await createViteServer({
    configFile: false,
    root: ROOT,
    logLevel: 'error',
    cacheDir,
    optimizeDeps: { entries: ['e2e/map-view/index.html'] },
    resolve: { alias: { '@': join(ROOT, 'src') } },
    server: { host: 'localhost', port: 0, hmr: false, watch: null },
    plugins: [
      {
        name: 'harness-styles',
        configureServer: ({ middlewares }) => {
          middlewares.use(`${PAGE}styles.css`, (_request, response) => {
            response.setHeader('Content-Type', 'text/css');
            response.end(styles);
          });
        },
      },
    ],
  });
  await server.listen();
  const { port } = server.httpServer?.address() as AddressInfo;
  return {
    url: `http://localhost:${port}${PAGE}`,
    close: async () => {
      await server.close();
      await rm(cacheDir, { recursive: true, force: true });
    },
  };
}
