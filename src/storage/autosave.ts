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
  readonly revision: number;
  readonly onChange: (status: AutosaveStatus) => void;
  /** Called after each save, before `onChange`. */
  readonly onSaved?: (info: SaveInfo) => void;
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
  revision: loadedRevision,
  onChange,
  onSaved,
  delay = 400,
  maxDelay = 3000,
}: AutosaveOptions): Autosave {
  let revision = loadedRevision;
  let status: AutosaveStatus = { state: 'saved' };
  let pending: MapDocument | undefined;
  let running: Promise<void> | undefined;
  let pauseTimer: ReturnType<typeof setTimeout> | undefined;
  let maxTimer: ReturnType<typeof setTimeout> | undefined;

  function report(next: AutosaveStatus): void {
    status = next;
    onChange(status);
  }

  async function savePending(): Promise<void> {
    while (pending) {
      const document = pending;
      pending = undefined;
      try {
        const saved = await save(withRevision(document, revision));
        revision = saved.revision;
        onSaved?.(saved);
      } catch (error) {
        pending ??= document;
        const failure =
          error instanceof StorageError
            ? error
            : new StorageError('unavailable', 'Saving failed.', {
                cause: error,
              });
        running = undefined;
        report({ state: 'failed', error: failure });
        return;
      }
    }
    running = undefined;
    report({ state: 'saved' });
  }

  async function flush(): Promise<AutosaveStatus> {
    clearTimeout(pauseTimer);
    clearTimeout(maxTimer);
    maxTimer = undefined;
    if (pending) running ??= savePending();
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
 * Saves as soon as the tab is hidden. A page that goes away has no time to finish
 * a save, so while there are unsaved edits the browser asks before leaving.
 */
export function flushWhenLeaving(
  autosave: Pick<Autosave, 'flush' | 'hasUnsavedEdits'>
): () => void {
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
