'use client';

import { useEffect, useState } from 'react';
import type { MapId } from '@/model';
import { flushWhenLeaving, StorageError } from '@/storage';
import { type EditorStore, openEditor } from './editor-store';
import { listenForShortcuts } from './shortcuts';

export type EditorSession =
  | { readonly state: 'opening' }
  | { readonly state: 'open'; readonly store: EditorStore }
  | { readonly state: 'failed'; readonly error: StorageError };

/** Opens the map while the component is mounted; saves and closes it afterwards. */
export function useEditorSession(mapId: MapId): EditorSession {
  const [session, setSession] = useState<EditorSession>({ state: 'opening' });

  useEffect(() => {
    let isActive = true;
    let stop = () => {};

    async function open() {
      try {
        const store = await openEditor(mapId);
        if (!isActive) return store.close();
        const stopFlushing = flushWhenLeaving(store);
        const stopShortcuts = listenForShortcuts(store);
        stop = () => {
          stopFlushing();
          stopShortcuts();
          void store.close();
        };
        setSession({ state: 'open', store });
      } catch (error) {
        if (!(error instanceof StorageError)) throw error;
        if (isActive) setSession({ state: 'failed', error });
      }
    }

    void open();
    return () => {
      isActive = false;
      stop();
    };
  }, [mapId]);

  return session;
}
