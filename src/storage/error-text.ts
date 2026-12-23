import type { StorageErrorCode } from './errors';

const TEXTS: Readonly<Record<StorageErrorCode, string>> = {
  full: 'There is no space left for this browser’s data. Free up some space on your computer, then try again.',
  unavailable:
    'This browser is not letting the app store data. A private window or strict privacy settings can cause this.',
  corrupt: 'This map is damaged and cannot be opened.',
  'newer-version': 'This map was made with a newer version of the app.',
  stale: 'This map was changed in another tab.',
  'not-found': 'This map is no longer in this browser.',
};

/** What to tell the user; say next to it what they can do in that place. */
export function storageErrorText(code: StorageErrorCode): string {
  return TEXTS[code];
}
