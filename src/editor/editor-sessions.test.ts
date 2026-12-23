import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renameMap } from '@/model';
import { buildMap } from '@/model/testing';
import { createMapStorage, type MapStorage, StorageError } from '@/storage';
import { createEditorSessions, type EditorSessions } from './editor-sessions';
import type { EditorStore } from './editor-store';

const stopGuard = vi.fn();
let storage: MapStorage;
let sessions: EditorSessions;

const rename = (store: EditorStore, title: string) =>
  store.edit(map => renameMap(map, title));

beforeEach(async () => {
  stopGuard.mockClear();
  storage = createMapStorage({ databaseName: crypto.randomUUID() });
  await storage.createMap(buildMap());
  sessions = createEditorSessions(storage, () => stopGuard);
});

describe('editor sessions', () => {
  it('opens the map again only after the last session has saved', async () => {
    const first = await sessions.acquire('map');
    rename(first, 'First');
    void sessions.release('map', first);
    const second = await sessions.acquire('map');
    expect(second).not.toBe(first);
    expect(second.getState().document.title).toBe('First');
    expect(stopGuard).toHaveBeenCalledTimes(1);

    rename(second, 'Second');
    expect(await second.flush()).toEqual({ state: 'saved' });
    await sessions.release('map', second);
  });

  it('keeps edits that could not be saved, and guards them', async () => {
    const saveMap = vi
      .spyOn(storage, 'saveMap')
      .mockRejectedValue(new StorageError('full', 'Full'));
    sessions = createEditorSessions(storage, () => stopGuard);
    const store = await sessions.acquire('map');
    rename(store, 'Kept');
    await sessions.release('map', store);
    expect(stopGuard).not.toHaveBeenCalled();

    expect(await sessions.acquire('map')).toBe(store);
    saveMap.mockRestore();
    expect(store.getState()).toMatchObject({
      document: { title: 'Kept' },
      canUndo: true,
    });
  });

  it('does not keep edits the user gave up', async () => {
    vi.spyOn(storage, 'saveMap').mockRejectedValue(
      new StorageError('full', 'Full')
    );
    const store = await sessions.acquire('map');
    rename(store, 'Given up');
    await store.close();
    await sessions.release('map', store);
    expect(stopGuard).toHaveBeenCalledTimes(1);
    const next = await sessions.acquire('map');
    expect(next.getState().document.title).toBe('Test map');
    await sessions.release('map', next);
  });
});
