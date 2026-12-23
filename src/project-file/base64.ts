// `String.fromCharCode` takes a limited number of arguments. A multiple of three
// bytes needs no padding, so the parts can be joined.
const CHUNK_SIZE = 3 * 8192;

export function toBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let start = 0; start < bytes.length; start += CHUNK_SIZE) {
    const chunk = bytes.subarray(start, start + CHUNK_SIZE);
    parts.push(btoa(String.fromCharCode(...chunk)));
  }
  return parts.join('');
}

/** Throws when the text is not base64. */
export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), character => character.charCodeAt(0));
}
