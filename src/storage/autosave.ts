import { type MapDocument, withRevision } from '@/model';
import { StorageError } from './errors';
import type { SaveInfo } from './map-storage';

export type AutosaveStatus =
  | { readonly state: 'saved' }
  /** Waiting for a pause in the editing, or writing. */
  | { readonly state: 'saving' }
  /** The edits are only in memory. The next edit or `flush` tries again. */
  | { readonly state: 'failed'; readonly error: StorageError };

export interface AutosaveOptions {
  readonly save: (document: MapDocument) => Promise<SaveInfo>;
  /** Of the document as it was loaded. */
  readonly info: SaveInfo;
  readonly onChange: (status: AutosaveStatus, info: SaveInfo) => void;
  /** Saves after this pause in the editing, in milliseconds. */
  readonly delay?: number;
  /** Saves at least this often while the editing goes on. */
  readonly maxDelay?: number;
}

export interface Autosave {
  /** Its revision does not matter: autosave puts the last saved one on it. */
  schedule(document: MapDocument): void;
  /** Saves now. Never rejects: a failure is in the status it resolves with. */
  flush(): Promise<AutosaveStatus>;
  hasUnsavedEdits(): boolean;
}

export function createAutosave({
  save,
  info: loadedInfo,
  onChange,
  delay = 400,
  maxDelay = 3000,
}: AutosaveOptions): Autosave {
  let info = loadedInfo;
  let status: AutosaveStatus = { state: 'saved' };
  let pending: MapDocument | undefined;
  let running: Promise<void> | undefined;
  let pauseTimer: ReturnType<typeof setTimeout> | undefined;
  let maxTimer: ReturnType<typeof setTimeout> | undefined;

  function report(next: AutosaveStatus): void {
    status = next;
    onChange(status, info);
  }

  async function savePending(): Promise<void> {
    while (pending) {
      const document = pending;
      pending = undefined;
      try {
        info = await save(withRevision(document, info.revision));
      } catch (error) {
        pending ??= document;
        const failure =
          error instanceof StorageError
            ? error
            : new StorageError('unavailable', 'Saving failed.', {
                cause: error,
              });
        report({ state: 'failed', error: failure });
        return;
      }
    }
    report({ state: 'saved' });
  }

  async function flush(): Promise<AutosaveStatus> {
    clearTimeout(pauseTimer);
    clearTimeout(maxTimer);
    maxTimer = undefined;
    if (pending && !running) {
      running = savePending().finally(() => {
        running = undefined;
      });
    }
    await running;
    return status;
  }

  return {
    schedule(document) {
      pending = document;
      clearTimeout(pauseTimer);
      pauseTimer = setTimeout(flush, delay);
      maxTimer ??= setTimeout(flush, maxDelay);
      if (status.state === 'saved') report({ state: 'saving' });
    },
    flush,
    hasUnsavedEdits: () => pending !== undefined || running !== undefined,
  };
}

/**
 * Saves when the tab is hidden or closed. A tab that closes within the short
 * pause before a save, or after a failed one, asks the user first.
 */
export function flushWhenLeaving(autosave: Autosave): () => void {
  const flush = () => void autosave.flush();
  const flushWhenHidden = () => {
    if (document.visibilityState === 'hidden') flush();
  };
  const warnAboutUnsavedEdits = (event: BeforeUnloadEvent) => {
    if (!autosave.hasUnsavedEdits()) return;
    flush();
    event.preventDefault();
  };
  document.addEventListener('visibilitychange', flushWhenHidden);
  window.addEventListener('pagehide', flush);
  window.addEventListener('beforeunload', warnAboutUnsavedEdits);
  return () => {
    document.removeEventListener('visibilitychange', flushWhenHidden);
    window.removeEventListener('pagehide', flush);
    window.removeEventListener('beforeunload', warnAboutUnsavedEdits);
  };
}
