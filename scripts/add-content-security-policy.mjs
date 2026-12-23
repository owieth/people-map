// Runs after `next build`. Adds the policy to every exported page, with a hash for
// each script written into it.
import { createHash } from 'node:crypto';
import { glob, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { contentSecurityPolicy } from '../src/content-security-policy.mjs';

const INLINE_SCRIPT = /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g;
// Browsers must know the character set first; everything after obeys the policy.
const CHARSET = /<meta charset="utf-8"\s*\/?>/i;

export function addPolicy(html) {
  if (!CHARSET.test(html)) throw new Error('The page has no <meta charset>.');
  const hashes = [...html.matchAll(INLINE_SCRIPT)].map(
    ([, script]) =>
      `'sha256-${createHash('sha256').update(script).digest('base64')}'`
  );
  const policy = contentSecurityPolicy([...new Set(hashes)]);
  return html.replace(
    CHARSET,
    charset =>
      `${charset}<meta http-equiv="Content-Security-Policy" content="${policy}"/>`
  );
}

async function addPolicyToExport() {
  const root = join(import.meta.dirname, '..', 'out');
  let count = 0;
  for await (const file of glob('**/*.html', { cwd: root })) {
    const path = join(root, file);
    await writeFile(path, addPolicy(await readFile(path, 'utf8')));
    count += 1;
  }
  if (count === 0) throw new Error(`There are no pages in ${root}.`);
}

if (import.meta.main) await addPolicyToExport();
