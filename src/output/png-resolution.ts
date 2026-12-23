const SIGNATURE_LENGTH = 8;
const METRES_PER_INCH = 0.0254;
const TYPE = 'pHYs';

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit += 1)
    crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  return crc;
});

function computeCrc(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ byte) & 0xff];
  return (crc ^ 0xffffffff) >>> 0;
}

/** Length, type, content and checksum, as the PNG format asks. */
function createResolutionChunk(dotsPerInch: number): Uint8Array<ArrayBuffer> {
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  const dotsPerMetre = Math.round(dotsPerInch / METRES_PER_INCH);
  view.setUint32(0, 9);
  chunk.set(new TextEncoder().encode(TYPE), 4);
  view.setUint32(8, dotsPerMetre);
  view.setUint32(12, dotsPerMetre);
  view.setUint8(16, 1);
  view.setUint32(17, computeCrc(chunk.subarray(4, 17)));
  return chunk;
}

/** Without it, programs assume 72 dots per inch and place the map much too large. */
export async function setResolution(
  png: Blob,
  dotsPerInch: number
): Promise<Blob> {
  const bytes = new Uint8Array(await png.arrayBuffer());
  const view = new DataView(bytes.buffer);
  // The header chunk always comes first.
  const headerEnd = SIGNATURE_LENGTH + 12 + view.getUint32(SIGNATURE_LENGTH);
  return new Blob(
    [
      bytes.subarray(0, headerEnd),
      createResolutionChunk(dotsPerInch),
      bytes.subarray(headerEnd),
    ],
    { type: 'image/png' }
  );
}
