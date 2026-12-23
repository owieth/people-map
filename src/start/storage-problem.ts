import { StorageError, storageErrorText } from '@/storage';

/** The text to show when `work` fails in storage, or nothing when it succeeds. */
export async function storageProblem(
  work: Promise<unknown>
): Promise<string | undefined> {
  try {
    await work;
    return undefined;
  } catch (error) {
    if (!(error instanceof StorageError)) throw error;
    return storageErrorText(error.code);
  }
}
