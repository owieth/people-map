/**
 * Lets the page load, connect and post only to its own address. It cannot stop
 * everything, such as a link or `location` leading elsewhere, so the checks on
 * imported files still matter. Without a server to send headers, the policy is a
 * `<meta>` element: `scripts/add-content-security-policy.mjs` puts it in the
 * static export, and the root layout adds the looser one for `next dev`.
 *
 * @param {readonly string[]} scriptSources
 */
export function contentSecurityPolicy(scriptSources) {
  return Object.entries({
    'default-src': ["'none'"],
    'script-src': ["'self'", ...scriptSources],
    // React and Base UI set styles in the markup, which no hash can cover.
    'style-src': ["'self'", "'unsafe-inline'"],
    // Photos are shown from memory (blob:) and embedded in the PNG export (data:).
    'img-src': ["'self'", 'blob:', 'data:'],
    // The PNG export embeds its fonts.
    'font-src': ["'self'", 'data:'],
    'connect-src': ["'self'"],
    // Without this, workers follow `script-src`, and they do not inherit the policy.
    'worker-src': ["'none'"],
    'base-uri': ["'none'"],
    'form-action': ["'none'"],
  })
    .map(([directive, sources]) => [directive, ...sources].join(' '))
    .join('; ');
}

/** Next.js compiles code in the browser and adds changing scripts while developing. */
export const DEVELOPMENT_POLICY = contentSecurityPolicy([
  "'unsafe-inline'",
  "'unsafe-eval'",
]);
