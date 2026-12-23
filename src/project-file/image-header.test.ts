import { describe, expect, it } from 'vitest';
import { readImageHeader } from './image-header';

const bytes = (...parts: (string | number[])[]) =>
  Uint8Array.from(
    parts.flatMap(part =>
      typeof part === 'string'
        ? Array.from(part, character => character.charCodeAt(0))
        : part
    )
  );

const PNG = bytes(
  '\x89PNG\r\n\x1a\n',
  [0, 0, 0, 13],
  'IHDR',
  [0, 0, 2, 0],
  [0, 0, 1, 0]
);
const JPEG = bytes(
  [0xff, 0xd8],
  [0xff, 0xe0, 0, 4, 1, 2], // A segment to skip.
  [0xff, 0xff, 0xc4, 0, 3, 9], // Padding, then a table that looks like a frame.
  [0xff, 0xc2, 0, 17, 8, 1, 0, 2, 0]
);
const riff = (chunk: string, ...content: number[][]) =>
  bytes('RIFF', [0, 0, 0, 0], 'WEBP', chunk, [0, 0, 0, 0], ...content);
const WEBP_LOSSY = riff('VP8 ', [0, 0, 0, 0x9d, 1, 0x2a], [0, 2], [0, 1]);
const WEBP_LOSSLESS = riff('VP8L', [0x2f, 0xff, 0xc1, 0x3f, 0]);
const WEBP_EXTENDED = riff('VP8X', [0, 0, 0, 0], [0xff, 1, 0], [0xff, 0, 0]);

describe('readImageHeader', () => {
  it.each([
    ['PNG', PNG, 'image/png'],
    ['JPEG', JPEG, 'image/jpeg'],
    ['lossy WebP', WEBP_LOSSY, 'image/webp'],
    ['lossless WebP', WEBP_LOSSLESS, 'image/webp'],
    ['extended WebP', WEBP_EXTENDED, 'image/webp'],
  ])('reads the type and size of a %s', (_, image, type) => {
    expect(readImageHeader(image)).toEqual({ type, width: 512, height: 256 });
  });

  it.each([
    ['PNG', PNG],
    ['JPEG', JPEG],
    ['lossy WebP', WEBP_LOSSY],
    ['lossless WebP', WEBP_LOSSLESS],
    ['extended WebP', WEBP_EXTENDED],
  ])('rejects a %s that ends too early, wherever that is', (_, image) => {
    for (let length = 0; length < image.length; length++)
      expect(readImageHeader(image.slice(0, length))).toBeUndefined();
  });

  it.each([
    ['nothing', bytes()],
    ['an SVG', bytes('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ['a GIF', bytes('GIF89a', [0, 2, 0, 1, 0, 0, 0, 0, 0, 0])],
    [
      'another RIFF file',
      bytes('RIFF', [0, 0, 0, 0], 'WAVEfmt ', [1, 2, 3, 4]),
    ],
    [
      'a JPEG without a frame',
      bytes([0xff, 0xd8, 0xff, 0xe0, 0, 2, 0, 0, 0, 0]),
    ],
  ])('rejects %s', (_, content) => {
    expect(readImageHeader(content)).toBeUndefined();
  });
});
