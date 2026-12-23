import { expect, it } from 'vitest';
import { explainUnreadable } from './read-photo';

const bytes = (text: string) =>
  Uint8Array.from(text, character => character.charCodeAt(0));

it.each([
  ['\0\0\0\x18ftypheic\0\0\0\0mif1', 'heic'],
  ['\0\0\0\x18ftypmif1\0\0\0\0heic', 'heic'],
  ['\xff\xd8\xff\xe0 cut off', 'damaged'],
  ['\x89PNG\r\n\x1a\n', 'damaged'],
  ['GIF89a', 'damaged'],
  ['RIFF\n\0\r\0WEBPVP8 ', 'damaged'],
  ['\0\0\0\x18ftypmp42\0\0\0\0isom', 'not-a-photo'],
  ['%PDF-1.7', 'not-a-photo'],
  ['', 'not-a-photo'],
])('tells why %j cannot be read', (start, code) => {
  expect(explainUnreadable(bytes(start))).toBe(code);
});
