import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, sep } from "node:path";

const ROOT = join(import.meta.dirname, "..", "out");
const CONTENT_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

const port = Number(process.argv[2]);

async function isFile(path) {
  return stat(path).then(
    (entry) => entry.isFile(),
    () => false,
  );
}

function decodePath(url) {
  try {
    return decodeURIComponent(new URL(url, "http://localhost").pathname);
  } catch {
    return null;
  }
}

async function findFile(url) {
  const path = decodePath(url);
  if (path === null || path.includes("\0")) return null;
  const base = join(ROOT, path);
  if (base !== ROOT && !base.startsWith(ROOT + sep)) return null;
  for (const candidate of [base, `${base}.html`, join(base, "index.html")]) {
    if (await isFile(candidate)) return candidate;
  }
  return null;
}

if (!(await isFile(join(ROOT, "index.html")))) {
  console.error("There is no build to serve. Run `npm run build` first.");
  process.exit(1);
}

const server = createServer(async (request, response) => {
  const found = await findFile(request.url ?? "/");
  const file = found ?? join(ROOT, "404.html");
  response.writeHead(found ? 200 : 404, {
    "Content-Type": CONTENT_TYPES[extname(file)] ?? "application/octet-stream",
    "Cache-Control": "no-cache",
  });
  if (request.method === "HEAD") {
    response.end();
    return;
  }
  createReadStream(file)
    .on("error", () => response.destroy())
    .pipe(response);
});

server.on("error", (error) => {
  console.error(`Could not start on port ${port}: ${error.message}`);
  process.exit(1);
});
server.listen(port, "localhost", () => {
  console.log(`Serving the static export at http://localhost:${port}`);
});
