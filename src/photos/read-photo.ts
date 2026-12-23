export type PhotoErrorCode = 'heic' | 'damaged' | 'not-a-photo' | 'too-large';

const TEXTS: Readonly<Record<PhotoErrorCode, string>> = {
  heic: 'This browser cannot read HEIC photos. Save the photo as JPEG, then try again.',
  damaged: 'This photo cannot be opened. It is damaged or far too large.',
  'not-a-photo':
    'This file is not a photo the app can read. Use JPEG, PNG or WebP.',
  'too-large':
    'This photo is too large. Use one below 100 MB and 250 megapixels.',
};

export function photoErrorText(code: PhotoErrorCode): string {
  return TEXTS[code];
}

/** The message is for developers; choose the text to show by `code`. */
export class PhotoError extends Error {
  override readonly name = 'PhotoError';

  constructor(
    readonly code: PhotoErrorCode,
    options?: ErrorOptions
  ) {
    super(`The photo could not be read: ${code}.`, options);
  }
}

const MAX_SIZE = 100 * 1024 * 1024;
/** Safari draws far larger images as one plain color, without an error. */
const MAX_PIXELS = 250_000_000;
const HEIC_BRAND = /^ftyp(hei[cfmsx]|hev[cmsx]|mif1|msf1)/;
const KNOWN_FORMAT = /^(\xff\xd8\xff|\x89PNG|GIF8|RIFF[^]{4}WEBP)/;

/** Files often come without a type or with a wrong one, so this reads the content. */
export function explainUnreadable(start: Uint8Array): PhotoErrorCode {
  const text = String.fromCharCode(...start.subarray(0, 16));
  if (HEIC_BRAND.test(text.slice(4))) return 'heic';
  return KNOWN_FORMAT.test(text) ? 'damaged' : 'not-a-photo';
}

export interface OpenPhoto {
  /** Decoded, and turned the way the camera was held. */
  readonly image: HTMLImageElement;
  /** Call it when the image is no longer shown. */
  readonly release: () => void;
}

/** Rejects with a `PhotoError`. */
export async function readPhoto(file: Blob): Promise<OpenPhoto> {
  if (file.size > MAX_SIZE) throw new PhotoError('too-large');
  // An SVG is a document with scripts and links, not a photo.
  if (file.type === 'image/svg+xml') throw new PhotoError('not-a-photo');
  // `release` revokes it.
  // react-doctor-disable-next-line react-doctor/no-create-object-url-without-revoke
  const url = URL.createObjectURL(file);
  const release = () => URL.revokeObjectURL(url);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch (error) {
    release();
    const start = await file
      .slice(0, 16)
      .arrayBuffer()
      .catch(() => new ArrayBuffer(0));
    throw new PhotoError(explainUnreadable(new Uint8Array(start)), {
      cause: error,
    });
  }
  if (image.naturalWidth * image.naturalHeight > MAX_PIXELS) {
    release();
    throw new PhotoError('too-large');
  }
  return { image, release };
}
