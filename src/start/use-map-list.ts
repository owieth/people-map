'use client';

import { useEffect, useState } from 'react';
import { type MapListItem, mapStorage, StorageError } from '@/storage';

export type MapList =
  | { readonly state: 'loading' }
  | { readonly state: 'ready'; readonly maps: readonly MapListItem[] }
  | { readonly state: 'failed'; readonly error: StorageError };

async function readMapList(): Promise<MapList> {
  try {
    return { state: 'ready', maps: await mapStorage.listMaps() };
  } catch (error) {
    if (!(error instanceof StorageError)) throw error;
    return { state: 'failed', error };
  }
}

/** Reads the list again when the user returns from another tab. */
export function useMapList(): readonly [MapList, () => Promise<void>] {
  const [list, setList] = useState<MapList>({ state: 'loading' });

  useEffect(() => {
    const update = () => void readMapList().then(setList);
    update();
    window.addEventListener('focus', update);
    return () => window.removeEventListener('focus', update);
  }, []);

  return [list, async () => setList(await readMapList())];
}
