import 'fake-indexeddb/auto';
import { IDBObjectStore } from 'fake-indexeddb';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addPerson,
  createMapDocument,
  type MapDocument,
  removePerson,
  updatePerson,
} from '@/model';
import { createAutosave } from './autosave';
import { createMapStorage, type MapStorage } from './map-storage';

let databaseName: string;
let time: number;
let storage: MapStorage;

/** A second one stands for another tab, or for this one after a reload. */
const openStorage = () => createMapStorage({ databaseName, now: () => time });

const photo = (text: string) => new Blob([text], { type: 'image/webp' });

function newMap(id = 'map', name = 'Robin'): MapDocument {
  return createMapDocument({
    id,
    title: `${name}'s map`,
    centerPerson: { id: 'center', name },
  });
}

const withPhoto = (document: MapDocument, photoId?: string) =>
  updatePerson(document, 'center', { photoId });

async function openRawDatabase() {
  return openDB(databaseName);
}

async function countRecords(): Promise<number> {
  const database = await openRawDatabase();
  const counts = await Promise.all(
    [...database.objectStoreNames].map(name => database.count(name))
  );
  database.close();
  return counts.reduce((sum, count) => sum + count, 0);
}

async function overwriteRecord(record: object): Promise<void> {
  const database = await openRawDatabase();
  await database.put('maps', record);
  database.close();
}

beforeEach(() => {
  databaseName = crypto.randomUUID();
  time = 1000;
  storage = openStorage();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await storage.close();
});

describe('maps', () => {
  it('keeps a map with photos across a reload', async () => {
    const document = withPhoto(newMap(), 'portrait');
    await storage.createMap(
      document,
      new Map([['portrait', photo('first face')]])
    );
    await storage.close();

    const reloaded = openStorage();
    const { document: stored, photos } = await reloaded.loadMap('map');
    await reloaded.close();

    expect(stored).toEqual(document);
    expect([...photos.keys()]).toEqual(['portrait']);
    expect(photos.get('portrait')?.type).toBe('image/webp');
    expect(await photos.get('portrait')?.text()).toBe('first face');
  });

  it('lists maps by their last change', async () => {
    await storage.createMap(newMap('older', 'Ada'));
    time = 2000;
    await storage.createMap(newMap('newer', 'Ben'));
    time = 3000;
    await storage.renameMap('older', 'Family');

    expect(await storage.listMaps()).toEqual([
      {
        status: 'ok',
        id: 'older',
        title: 'Family',
        peopleCount: 1,
        info: { revision: 1, changedAt: 3000, isFileCurrent: false },
      },
      {
        status: 'ok',
        id: 'newer',
        title: "Ben's map",
        peopleCount: 1,
        info: { revision: 0, changedAt: 2000, isFileCurrent: false },
      },
    ]);
  });

  it('starts every created map at revision 0', async () => {
    const info = await storage.createMap({ ...newMap(), revision: 12 });
    expect(info.revision).toBe(0);
    expect((await storage.loadMap('map')).document.revision).toBe(0);
  });

  it('never replaces a good map with a broken one', async () => {
    await storage.createMap(newMap());
    const broken = { ...newMap(), centerPersonId: 'gone' };
    await expect(storage.saveMap(broken)).rejects.toMatchObject({
      code: 'corrupt',
    });
    await expect(
      storage.createMap({ ...broken, id: 'other' })
    ).rejects.toMatchObject({ code: 'corrupt' });
    expect((await storage.loadMap('map')).document).toEqual(newMap());
    expect(await countRecords()).toBe(1);
  });

  it('does not report a map id used twice as a storage problem', async () => {
    await storage.createMap(newMap());
    await expect(storage.createMap(newMap())).rejects.toMatchObject({
      name: 'ConstraintError',
    });
  });

  it('stores nothing when a map cannot be created with its photos', async () => {
    vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (
      this: IDBObjectStore,
      value
    ) {
      if (this.name === 'photos') throw quotaExceeded();
      return this.put(value);
    });
    await expect(
      storage.createMap(newMap(), new Map([['portrait', photo('face')]]))
    ).rejects.toMatchObject({ code: 'full' });
    expect(await countRecords()).toBe(0);
  });

  it('rejects an empty title and keeps the old one', async () => {
    await storage.createMap(newMap());
    await expect(storage.renameMap('map', ' ')).rejects.toMatchObject({
      code: 'invalid-value',
    });
    expect((await storage.loadMap('map')).document.title).toBe("Robin's map");
  });

  it('tracks when a map was last saved to a file', async () => {
    const document = newMap();
    await storage.createMap(document);
    time = 2000;
    expect(await storage.markSavedToFile('map', 0)).toEqual({
      revision: 0,
      changedAt: 1000,
      fileSavedAt: 2000,
      isFileCurrent: true,
    });
    time = 3000;
    expect(await storage.saveMap(document)).toEqual({
      revision: 1,
      changedAt: 3000,
      fileSavedAt: 2000,
      isFileCurrent: false,
    });
  });
});

describe('deleting', () => {
  beforeEach(async () => {
    for (const id of ['map', 'map-2']) {
      const document = withPhoto(newMap(id), 'portrait');
      await storage.createMap(
        document,
        new Map([['portrait', photo(`face of ${id}`)]])
      );
    }
  });

  it('removes a map with its photos and leaves the others alone', async () => {
    await storage.deleteMap('map');
    await expect(storage.loadMap('map')).rejects.toMatchObject({
      code: 'not-found',
    });
    expect(await countRecords()).toBe(2);
    const { photos } = await storage.loadMap('map-2');
    expect(await photos.get('portrait')?.text()).toBe('face of map-2');
  });

  it('leaves no database content after deleting everything', async () => {
    expect(await countRecords()).toBe(4);
    await storage.deleteEverything();
    expect(await countRecords()).toBe(0);
  });

  it('does not bring a deleted map back when another tab saves it', async () => {
    const otherTab = openStorage();
    const { document } = await otherTab.loadMap('map');
    await storage.deleteEverything();
    await expect(otherTab.saveMap(document)).rejects.toMatchObject({
      code: 'not-found',
    });
    await expect(
      otherTab.addPhoto('map', 'late', photo('late'))
    ).rejects.toMatchObject({ code: 'not-found' });
    expect(await countRecords()).toBe(0);
    await otherTab.close();
  });
});

describe('stale writes', () => {
  it('rejects the second of two tabs and keeps the first edit', async () => {
    await storage.createMap(newMap());
    const otherTab = openStorage();
    const mine = await storage.loadMap('map');
    const theirs = await otherTab.loadMap('map');

    await storage.saveMap(addPerson(mine.document, { id: 'a', name: 'Ada' }));
    await expect(
      otherTab.saveMap(addPerson(theirs.document, { id: 'b', name: 'Ben' }))
    ).rejects.toMatchObject({ name: 'StorageError', code: 'stale' });

    const { document } = await otherTab.loadMap('map');
    expect(document.revision).toBe(1);
    expect(document.people.map(person => person.name)).toEqual([
      'Robin',
      'Ada',
    ]);
    await otherTab.close();
  });

  it('lets only one of two simultaneous saves through', async () => {
    const document = newMap();
    await storage.createMap(document);
    const otherTab = openStorage();
    const results = await Promise.allSettled([
      storage.saveMap(document),
      otherTab.saveMap(document),
    ]);
    expect(results.map(result => result.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    await otherTab.close();
  });
});

function quotaExceeded(): DOMException {
  return new DOMException('The quota has been exceeded.', 'QuotaExceededError');
}

describe('autosave with storage', () => {
  it('saves again and again, until another tab was faster', async () => {
    await storage.createMap(newMap());
    const { document } = await storage.loadMap('map');
    const autosave = createAutosave({
      save: storage.saveMap,
      revision: document.revision,
      onChange: () => undefined,
    });
    const edit = (name: string) =>
      autosave.schedule(updatePerson(document, 'center', { name }));

    edit('Ada');
    expect(await autosave.flush()).toEqual({ state: 'saved' });
    edit('Ben');
    expect(await autosave.flush()).toEqual({ state: 'saved' });
    await storage.renameMap('map', 'Renamed elsewhere');
    edit('Cleo');
    expect(await autosave.flush()).toMatchObject({
      state: 'failed',
      error: { code: 'stale' },
    });
    const stored = await storage.loadMap('map');
    expect(stored.document.title).toBe('Renamed elsewhere');
    expect(stored.document.people[0]?.name).toBe('Ben');
  });
});

describe('storage errors', () => {
  it('reports full storage and keeps the last saved map', async () => {
    const document = newMap();
    await storage.createMap(document);
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw quotaExceeded();
    });
    const edited = addPerson(document, { id: 'a', name: 'Ada' });
    await expect(storage.saveMap(edited)).rejects.toMatchObject({
      name: 'StorageError',
      code: 'full',
    });
    vi.restoreAllMocks();
    expect((await storage.loadMap('map')).document).toEqual(document);
    await expect(storage.saveMap(edited)).resolves.toMatchObject({
      revision: 1,
    });
  });

  it('reports storage that fills up only when the transaction ends', async () => {
    const document = newMap();
    await storage.createMap(document);
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
      this: IDBObjectStore,
      value
    ) {
      const request = put.call(this, value);
      const { transaction } = this;
      request.addEventListener('success', () => {
        Object.defineProperty(transaction, 'error', { value: quotaExceeded() });
        transaction.abort();
      });
      return request;
    });
    await expect(storage.saveMap(document)).rejects.toMatchObject({
      code: 'full',
    });
    vi.restoreAllMocks();
    expect((await storage.loadMap('map')).document.revision).toBe(0);
  });

  it('reports a photo that does not fit', async () => {
    await storage.createMap(newMap());
    vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(() => {
      throw quotaExceeded();
    });
    await expect(
      storage.addPhoto('map', 'portrait', photo('face'))
    ).rejects.toMatchObject({ code: 'full' });
  });

  it('reports unavailable storage, then works once it is back', async () => {
    vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw new DOMException('Not allowed here.', 'SecurityError');
    });
    await expect(storage.listMaps()).rejects.toMatchObject({
      code: 'unavailable',
    });
    vi.restoreAllMocks();
    expect(await storage.listMaps()).toEqual([]);
  });

  it('opens a new connection when the browser dropped the old one', async () => {
    const transaction = vi.spyOn(IDBDatabase.prototype, 'transaction');
    await storage.createMap(newMap());
    (transaction.mock.contexts[0] as IDBDatabase).close();
    expect(await storage.listMaps()).toHaveLength(1);
  });

  it('makes way for a newer version of the database, then says so', async () => {
    await storage.createMap(newMap());
    const newer = await openDB(databaseName, 2);
    await expect(storage.listMaps()).rejects.toMatchObject({
      code: 'newer-version',
    });
    newer.close();
  });

  it('reports a session that cannot be locked', async () => {
    await storage.createMap(newMap());
    vi.spyOn(navigator.locks, 'request').mockRejectedValue(
      new DOMException('Not allowed here.', 'SecurityError')
    );
    await expect(storage.openMap('map')).rejects.toMatchObject({
      code: 'unavailable',
    });
  });

  it.each([
    ['a missing document', {}, 'corrupt', undefined],
    [
      'broken links',
      { document: { ...newMap(), title: 'Broken', centerPersonId: 'gone' } },
      'corrupt',
      'Broken',
    ],
    [
      'a newer version',
      { document: { schemaVersion: 99, title: 'From the future' } },
      'newer-version',
      'From the future',
    ],
  ])(
    'lists a record with %s so that it can be deleted',
    async (_, fields, code, title) => {
      await storage.createMap(newMap('good'));
      await overwriteRecord({ id: 'bad', changedAt: 1, ...fields });

      await expect(storage.loadMap('bad')).rejects.toMatchObject({ code });
      await expect(storage.openMap('bad')).rejects.toMatchObject({ code });
      const list = await storage.listMaps();
      expect(list.map(item => item.id)).toEqual(['good', 'bad']);
      expect(list[1]).toEqual({ status: 'unreadable', id: 'bad', title, code });

      await storage.deleteMap('bad');
      expect(await storage.listMaps()).toHaveLength(1);
    }
  );
});

describe('unused photos', () => {
  const photoIds = async () => [
    ...(await storage.loadMap('map')).photos.keys(),
  ];

  it('keeps a removed photo for undo and deletes it when the map closes', async () => {
    await storage.createMap(newMap());
    const session = await storage.openMap('map');
    await storage.addPhoto('map', 'old', photo('old'));
    await storage.addPhoto('map', 'new', photo('new'));
    const added = addPerson(session.document, {
      id: 'ada',
      name: 'Ada',
      photoId: 'old',
    });
    await storage.saveMap(added);
    const saved = await storage.loadMap('map');
    await storage.saveMap(
      withPhoto(removePerson(saved.document, 'ada'), 'new')
    );
    expect(await photoIds()).toEqual(['new', 'old']);

    await session.close();
    expect(await photoIds()).toEqual(['new']);
  });

  it('does not delete photos while another tab has the map open', async () => {
    await storage.createMap(newMap());
    const otherTab = openStorage();
    const first = await storage.openMap('map');
    await storage.addPhoto('map', 'old', photo('old'));
    const second = await otherTab.openMap('map');
    await second.close();
    expect(await photoIds()).toEqual(['old']);
    await first.close();
    expect(await photoIds()).toEqual([]);
    await otherTab.close();
  });

  it('keeps photos of edits that could not be saved', async () => {
    await storage.createMap(newMap());
    const session = await storage.openMap('map');
    await storage.addPhoto('map', 'new', photo('new'));
    await session.close({ keepPhotos: true });
    expect(await photoIds()).toEqual(['new']);
  });

  it('cleans up on opening when the tab was closed before it could', async () => {
    await storage.createMap(newMap(), new Map([['old', photo('old')]]));
    const session = await storage.openMap('map');
    expect(await photoIds()).toEqual([]);
    await session.close();
  });
});
