import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addGroup,
  addMembership,
  addParentLink,
  addPartnerLink,
  addPerson,
  addSiblingLink,
  removePerson,
  renameMap,
  updatePerson,
} from '@/model';
import { buildMap } from '@/model/testing';
import { createMapStorage, type MapStorage, StorageError } from '@/storage';
import { type EditorStore, openEditor } from './editor-store';

const family = buildMap(
  map => addPerson(map, { id: 'ada', name: 'Ada', photoId: 'portrait' }),
  map => addPerson(map, { id: 'ben', name: 'Ben' }),
  map =>
    addParentLink(map, {
      id: 'parent',
      parentId: 'ada',
      childId: 'center',
      type: 'biological',
    }),
  map =>
    addPartnerLink(map, {
      id: 'partner',
      personIds: ['ada', 'ben'],
      type: 'divorced',
    }),
  map => addSiblingLink(map, { id: 'sibling', personIds: ['ben', 'center'] }),
  map => addGroup(map, { id: 'choir', name: 'Choir', type: 'club' }),
  map => addMembership(map, 'ada', 'choir')
);

let storage: MapStorage;
let store: EditorStore;

const title = () => store.getState().document.title;
const rename = (text: string, field?: string) =>
  store.edit(map => renameMap(map, text), { field });
const storedDocument = async () => (await storage.loadMap('map')).document;

beforeEach(async () => {
  storage = createMapStorage({ databaseName: crypto.randomUUID() });
  await storage.createMap(
    family,
    new Map([['portrait', new Blob(['face'], { type: 'image/webp' })]])
  );
  store = await openEditor('map', storage);
});

afterEach(async () => {
  await store.close();
  await storage.close();
});

describe('editor store', () => {
  it('restores a deleted person with links, group and photo by one undo', async () => {
    store.select({ kind: 'person', personId: 'ada' });
    expect(store.edit(map => removePerson(map, 'ada'))).toBeNull();
    const { document, selection } = store.getState();
    expect(document.people).toHaveLength(2);
    expect(document.parentLinks).toEqual([]);
    expect(document.partnerLinks).toEqual([]);
    expect(document.memberships).toEqual([]);
    expect(selection).toBeNull();
    await store.flush();

    store.undo();
    await store.flush();
    expect(store.getState()).toMatchObject({
      document: family,
      selection: null,
      canUndo: false,
      canRedo: true,
    });
    expect({ ...(await storedDocument()), revision: 0 }).toEqual(family);
    const url = store.getState().photoUrls.get('portrait') ?? '';
    expect(await (await fetch(url)).text()).toBe('face');

    await store.close();
    expect((await storage.loadMap('map')).photos.size).toBe(1);
  });

  it('undoes several operations in one edit together', () => {
    store.edit(map =>
      addSiblingLink(addPerson(map, { id: 'cleo', name: 'Cleo' }), {
        id: 'new-sibling',
        personIds: ['cleo', 'center'],
      })
    );
    store.undo();
    expect(store.getState().document).toEqual(family);
  });

  it('redoes, and forgets the redo after a new edit', () => {
    rename('A');
    store.undo();
    store.redo();
    expect(title()).toBe('A');
    store.undo();
    rename('B');
    expect(store.getState().canRedo).toBe(false);
    store.redo();
    expect(title()).toBe('B');
  });

  it('makes typing in one field one step until the field is left', () => {
    rename('N', 'title');
    rename('Ne', 'title');
    store.endField();
    rename('New', 'title');
    store.undo();
    expect(title()).toBe('Ne');
    store.undo();
    expect(title()).toBe('Test map');
  });

  describe('with text that cannot be saved', () => {
    const discard = vi.fn();
    const clear = () => {
      expect(rename('', 'title')).not.toBeNull();
      store.holdInvalidText({ field: 'title', discard });
    };

    beforeEach(() => {
      discard.mockClear();
      store.edit(map => updatePerson(map, 'ada', { job: 'Baker' }));
    });

    const expectOnlyTheEdit = () => {
      expect(discard).toHaveBeenCalledOnce();
      expect(title()).toBe('Test map');
      expect(store.getState()).toMatchObject({
        hasInvalidText: false,
        canRedo: false,
        document: { people: expect.arrayContaining([job('Baker')]) },
      });
      store.undo();
      expect(store.getState().document).toEqual(family);
      expect(store.getState().canUndo).toBe(false);
      store.redo();
      expect(store.getState().document.people).toContainEqual(job('Baker'));
    };
    const job = (text: string) =>
      expect.objectContaining({ id: 'ada', job: text });

    it('undo takes back only the clearing', () => {
      rename('Test', 'title');
      rename('T', 'title');
      clear();
      store.undo();
      expectOnlyTheEdit();
    });

    it('stores the text from before the clearing', async () => {
      rename('T', 'title');
      await store.flush();
      expect((await storedDocument()).title).toBe('T');
      clear();
      await store.flush();
      expect((await storedDocument()).title).toBe('Test map');
      rename('T', 'title');
      await store.flush();
      expect((await storedDocument()).title).toBe('T');
    });

    it('undo takes back a clearing at once', () => {
      clear();
      store.undo();
      expectOnlyTheEdit();
    });

    it('leaving the field leaves no step', () => {
      rename('T', 'title');
      clear();
      store.endField();
      expectOnlyTheEdit();
    });

    it('typing on makes one step of it all', () => {
      rename('T', 'title');
      clear();
      rename('New', 'title');
      store.endField();
      expect(discard).not.toHaveBeenCalled();
      expect(store.getState().hasInvalidText).toBe(false);
      store.undo();
      expect(title()).toBe('Test map');
      store.redo();
      expect(title()).toBe('New');
    });

    it('typing the same text again leaves no step', () => {
      clear();
      rename('Test map', 'title');
      expect(store.getState().hasInvalidText).toBe(false);
      store.undo();
      expect(store.getState().document).toEqual(family);
    });

    it('an edit elsewhere takes it back first', () => {
      rename('T', 'title');
      clear();
      store.edit(map => updatePerson(map, 'ben', { job: 'Cook' }));
      expect(discard).toHaveBeenCalledOnce();
      expect(title()).toBe('Test map');
      store.undo();
      expect(store.getState().document.people).toContainEqual(job('Baker'));
      expect(store.getState().canUndo).toBe(true);
    });

    it('can be undone when nothing else was edited', () => {
      store.undo();
      clear();
      expect(store.getState().canUndo).toBe(true);
      store.undo();
      expect(store.getState().canUndo).toBe(false);
      // Nothing was saved in between, so the redo is still good.
      store.redo();
      expect(store.getState().document.people).toContainEqual(job('Baker'));
    });
  });

  it('returns the broken rule and changes nothing', () => {
    const before = store.getState();
    expect(store.edit(map => removePerson(map, 'center'))).toMatchObject({
      code: 'center-person',
    });
    expect(rename(' ')).toMatchObject({ code: 'invalid-value' });
    expect(store.getState()).toBe(before);
  });

  it('saves edits, also after undoing past a save', async () => {
    rename('A');
    expect(store.getState().saveStatus.state).toBe('saving');
    expect(await store.flush()).toEqual({ state: 'saved' });
    expect(store.getState()).toMatchObject({
      saveStatus: { state: 'saved' },
      saveInfo: { revision: 1 },
    });
    store.undo();
    await store.flush();
    expect(await storedDocument()).toEqual({ ...family, revision: 2 });
  });

  it('shows a failed save and keeps the edit', async () => {
    const otherTab = await openEditor('map', storage);
    rename('Mine');
    otherTab.edit(map => renameMap(map, 'Theirs'));
    await otherTab.close();

    await store.flush();
    const { saveStatus } = store.getState();
    expect(saveStatus).toMatchObject({
      state: 'failed',
      error: { code: 'stale' },
    });
    expect(store.hasUnsavedEdits()).toBe(true);
    expect(title()).toBe('Mine');
    expect((await storedDocument()).title).toBe('Theirs');
  });

  const setPhoto = (map: typeof family, photoId: string) =>
    updatePerson(map, 'ada', { photoId });
  const photoOfAda = () =>
    store.getState().document.people.find(person => person.id === 'ada')
      ?.photoId ?? '';

  it('stores a new photo and keeps the replaced one for undo', async () => {
    expect(await store.addPhoto(new Blob(['new face']), setPhoto)).toBeNull();
    const photoId = photoOfAda();
    await store.flush();
    store.undo();
    expect(store.getState().document).toEqual(family);
    expect([...store.getState().photoUrls.keys()]).toEqual([
      'portrait',
      photoId,
    ]);
    store.redo();
    await store.close();
    expect([...(await storage.loadMap('map')).photos.keys()]).toEqual([
      photoId,
    ]);
  });

  it('saves a photo that is still being stored when the map closes', async () => {
    const adding = store.addPhoto(new Blob(['late']), setPhoto);
    expect(store.hasUnsavedEdits()).toBe(true);
    await store.close();
    expect(await adding).toBeNull();
    const { document, photos } = await storage.loadMap('map');
    expect(document.people).toContainEqual(
      expect.objectContaining({ id: 'ada', photoId: photoOfAda() })
    );
    expect(await photos.get(photoOfAda())?.text()).toBe('late');
  });

  it('ignores edits and photos after it closed', async () => {
    await store.close();
    rename('Late');
    expect(await store.addPhoto(new Blob(['late']), setPhoto)).toBeNull();
    await store.flush();
    const stored = await storage.loadMap('map');
    expect(stored.document).toEqual(family);
    expect(stored.photos.size).toBe(1);
    expect(store.hasUnsavedEdits()).toBe(false);
  });

  it('reports a photo that cannot be stored', async () => {
    vi.spyOn(storage, 'addPhoto').mockRejectedValue(
      new StorageError('full', 'Full')
    );
    const before = store.getState();
    await expect(
      store.addPhoto(new Blob(['x']), setPhoto)
    ).rejects.toMatchObject({ code: 'full' });
    expect(store.getState()).toBe(before);
    expect(store.hasUnsavedEdits()).toBe(false);
  });

  it('does not hold on to edits of a deleted map', async () => {
    await storage.deleteMap('map');
    rename('A');
    await store.flush();
    expect(store.getState().saveStatus).toMatchObject({
      error: { code: 'not-found' },
    });
    expect(store.hasUnsavedEdits()).toBe(false);
  });

  it('tells subscribers about changes only', () => {
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    rename('Test map');
    store.endField();
    store.undo();
    expect(listener).not.toHaveBeenCalled();
    rename('A');
    expect(listener).toHaveBeenCalled();
    listener.mockClear();
    unsubscribe();
    rename('B');
    expect(listener).not.toHaveBeenCalled();
  });

  it('cannot open a map that is gone', async () => {
    await expect(openEditor('gone', storage)).rejects.toMatchObject({
      code: 'not-found',
    });
  });
});
