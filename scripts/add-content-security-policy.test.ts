import { describe, expect, it } from 'vitest';
import { addPolicy } from './add-content-security-policy.mjs';

const page = (scripts: string) =>
  `<!DOCTYPE html><html><head><meta charSet="utf-8"/>${scripts}</head></html>`;

describe('addPolicy', () => {
  it('comes right after the character set', () => {
    expect(addPolicy(page(''))).toMatch(
      /<meta charSet="utf-8"\/><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; /
    );
  });

  it('allows the scripts in the page by hash, and no others', () => {
    const html = addPolicy(
      page(
        '<script src="/a.js" async=""></script><script id="b">alert(1)</script><script>alert(1)</script>'
      )
    );
    // From `printf 'alert(1)' | openssl dgst -sha256 -binary | base64`.
    expect(html).toContain(
      "script-src 'self' 'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI=';"
    );
  });

  it('fails when it cannot find the place', () => {
    expect(() => addPolicy('<html></html>')).toThrow('charset');
  });
});
