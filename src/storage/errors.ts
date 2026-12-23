export type StorageErrorCode =
  /** The disk or the browser's quota is full. */
  | 'full'
  /** The browser does not offer storage, or it stopped working. */
  | 'unavailable'
  /** The stored map cannot be read. */
  | 'corrupt'
  /** The stored map was written by a newer version of the app. */
  | 'newer-version'
  /** Someone else, usually another tab, saved this map in the meantime. */
  | 'stale'
  /** The map was deleted, perhaps in another tab. */
  | 'not-found';

/** The message is for developers; choose the text to show by `code`. */
export class StorageError extends Error {
  override readonly name = 'StorageError';

  constructor(
    readonly code: StorageErrorCode,
    message: string,
    options?: ErrorOptions
  ) {
    super(message, options);
  }
}

/**
 * Browser errors become a `StorageError`. Anything else is a bug and stays as it
 * is, and so does an id that is used twice (`ConstraintError`).
 */
export function toStorageError(error: unknown): unknown {
  if (!(error instanceof DOMException) || error.name === 'ConstraintError')
    return error;
  return error.name === 'QuotaExceededError'
    ? new StorageError('full', 'There is no space left.', { cause: error })
    : new StorageError('unavailable', error.message, { cause: error });
}
