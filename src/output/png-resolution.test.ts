import { crc32 } from 'node:zlib';
import { expect, it } from 'vitest';
import { setResolution } from './png-resolution';

const TINY_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

it('writes the dots per metre right after the header', async () => {
  const source = Buffer.from(TINY_PNG, 'base64');
  const png = await setResolution(new Blob([source]), 300);
  const bytes = Buffer.from(await png.arrayBuffer());
  const chunk = bytes.subarray(33, 54);
  expect(chunk.readUInt32BE(0)).toBe(9);
  expect(chunk.toString('latin1', 4, 8)).toBe('pHYs');
  expect([chunk.readUInt32BE(8), chunk.readUInt32BE(12)]).toEqual([
    11811, 11811,
  ]);
  expect(chunk[16]).toBe(1);
  expect(chunk.readUInt32BE(17)).toBe(crc32(chunk.subarray(4, 17)));
  expect(Buffer.concat([bytes.subarray(0, 33), bytes.subarray(54)])).toEqual(
    source
  );
});
