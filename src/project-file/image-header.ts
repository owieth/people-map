export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type PhotoType = (typeof PHOTO_TYPES)[number];

export interface ImageHeader {
  readonly type: PhotoType;
  readonly width: number;
  readonly height: number;
}

const PNG_SIGNATURE = '\x89PNG\r\n\x1a\n';

function readJpeg(view: DataView): ImageHeader | undefined {
  let offset = 2;
  while (view.getUint8(offset) === 0xff) {
    const marker = view.getUint8(offset + 1);
    if (marker === 0xff) {
      offset += 1; // Padding before a marker.
      continue;
    }
    const isFrame =
      marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) {
      return {
        type: 'image/jpeg',
        height: view.getUint16(offset + 5),
        width: view.getUint16(offset + 7),
      };
    }
    offset += 2 + view.getUint16(offset + 2);
  }
  return undefined;
}

function readWebp(view: DataView, chunk: string): ImageHeader | undefined {
  const type = 'image/webp';
  if (chunk === 'VP8X') {
    return {
      type,
      width: (view.getUint32(24, true) & 0xffffff) + 1,
      height: (view.getUint32(26, true) >>> 8) + 1,
    };
  }
  if (chunk === 'VP8 ') {
    return {
      type,
      width: view.getUint16(26, true) & 0x3fff,
      height: view.getUint16(28, true) & 0x3fff,
    };
  }
  if (chunk === 'VP8L') {
    const bits = view.getUint32(21, true);
    return {
      type,
      width: (bits & 0x3fff) + 1,
      height: ((bits >>> 14) & 0x3fff) + 1,
    };
  }
  return undefined;
}

/** Tells the type and size from the content. Undefined for anything but a photo type. */
export function readImageHeader(
  bytes: Uint8Array<ArrayBuffer>
): ImageHeader | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (start: number, end: number) =>
    String.fromCharCode(...bytes.subarray(start, end));
  try {
    if (text(0, 8) === PNG_SIGNATURE && text(12, 16) === 'IHDR') {
      return {
        type: 'image/png',
        width: view.getUint32(16),
        height: view.getUint32(20),
      };
    }
    if (text(0, 3) === '\xff\xd8\xff') return readJpeg(view);
    if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP')
      return readWebp(view, text(12, 16));
    return undefined;
  } catch (error) {
    if (error instanceof RangeError) return undefined; // The file ends too early.
    throw error;
  }
}
