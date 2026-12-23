'use client';

import { useEffect, useState } from 'react';
import type { MapId } from '@/model';
import { StorageError } from '@/storage';
import { editorSessions } from './editor-sessions';
import type { EditorStore } from './editor-store';
import { listenForShortcuts } from './shortcuts';

export type EditorSession =
  | { readonly state: 'opening' }
  | { readonly state: 'open'; readonly store: EditorStore }
  | { readonly state: 'failed'; readonly error: StorageError };

function asStorageError(error: unknown): StorageError {
  if (error instanceof StorageError) return error;
  console.error(error);
  return new StorageError('unavailable', 'The map did not open.', {
    cause: error,
  });
}

/** Holds the map open while the component is mounted. */
export function useEditorSession(mapId: MapId): EditorSession {
  const [session, setSession] = useState<EditorSession>({ state: 'opening' });

  useEffect(() => {
    let isActive = true;
    let stop = () => {};

    async function open() {
      try {
        const store = await editorSessions.acquire(mapId);
        if (!isActive) return await editorSessions.release(mapId, store);
        const stopShortcuts = listenForShortcuts(store);
        stop = () => {
          stopShortcuts();
          void editorSessions.release(mapId, store);
        };
        setSession({ state: 'open', store });
      } catch (error) {
        if (isActive)
          setSession({ state: 'failed', error: asStorageError(error) });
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
