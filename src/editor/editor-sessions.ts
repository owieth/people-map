import type { MapId } from '@/model';
import { flushWhenLeaving, type MapStorage, mapStorage } from '@/storage';
import { type EditorStore, openEditor } from './editor-store';

export interface EditorSessions {
  /** Waits for an earlier session of the map, and continues it if it has unsaved edits. */
  readonly acquire: (mapId: MapId) => Promise<EditorStore>;
  /**
   * Saves and closes the map. When that fails, the store is kept with its edits
   * and history until the map is opened again: the browser's Back button cannot
   * ask first.
   */
  readonly release: (mapId: MapId, store: EditorStore) => Promise<void>;
}

export function createEditorSessions(
  storage: MapStorage = mapStorage,
  guard: (store: EditorStore) => () => void = flushWhenLeaving
): EditorSessions {
  const kept = new Map<MapId, EditorStore>();
  const releases = new Map<MapId, Promise<void>>();
  const guards = new Map<EditorStore, () => void>();

  async function closeOrKeep(mapId: MapId, store: EditorStore): Promise<void> {
    // The Back button leaves a field without a blur.
    store.endField();
    await store.flush();
    if (store.hasUnsavedEdits()) {
      kept.set(mapId, store);
      return;
    }
    await store.close();
    guards.get(store)?.();
    guards.delete(store);
  }

  return {
    async acquire(mapId) {
      await releases.get(mapId);
      const store = kept.get(mapId) ?? (await openEditor(mapId, storage));
      kept.delete(mapId);
      if (!guards.has(store)) guards.set(store, guard(store));
      return store;
    },
    async release(mapId, store) {
      const releasing = closeOrKeep(mapId, store);
      releases.set(mapId, releasing);
      try {
        await releasing;
      } finally {
        if (releases.get(mapId) === releasing) releases.delete(mapId);
      }
    },
  };
}

export const editorSessions = createEditorSessions();
