import {
  type MapDocument,
  type MapId,
  parseMapDocument,
  type PhotoId,
  renameMap,
  withRevision,
} from '@/model';
import {
  createDatabase,
  type MapRecord,
  type PhotoRecord,
  type Transaction,
} from './database';
import { StorageError, type StorageErrorCode } from './errors';
import { holdSession, whenNotOpen } from './session-lock';

/** Times are milliseconds since 1970. */
export interface SaveInfo {
  readonly revision: number;
  readonly changedAt: number;
  /** When the map was last saved to a project file, if ever. */
  readonly fileSavedAt?: number;
  /** False when the map changed since then, or was never saved to a file. */
  readonly isFileCurrent: boolean;
}

export type Photos = ReadonlyMap<PhotoId, Blob>;

export interface StoredMap {
  readonly document: MapDocument;
  readonly info: SaveInfo;
  /** All of the map's photos, including those only undo in some tab needs. */
  readonly photos: Photos;
}

export type MapListItem =
  | {
      readonly status: 'ok';
      readonly id: MapId;
      readonly title: string;
      readonly peopleCount: number;
      readonly info: SaveInfo;
    }
  | {
      /** The map cannot be opened, only deleted. */
      readonly status: 'unreadable';
      readonly id: MapId;
      readonly title?: string;
      readonly code: StorageErrorCode;
    };

export interface MapSession extends StoredMap {
  /**
   * Call it after the last save: it deletes the photos the stored map does not
   * use. Pass `keepPhotos` while there are edits that could not be saved.
   */
  close(options?: { readonly keepPhotos?: boolean }): Promise<void>;
}

function assertRecord(
  record: MapRecord | undefined,
  mapId: MapId
): asserts record is MapRecord {
  if (!record) throw new StorageError('not-found', `There is no map ${mapId}.`);
}

/** Also checks documents on their way in, so a bug cannot replace a good map. */
function parseDocument(document: unknown): MapDocument {
  const result = parseMapDocument(document);
  if (result.ok) return result.document;
  throw new StorageError(
    result.code === 'newer-version' ? 'newer-version' : 'corrupt',
    result.reason
  );
}

function saveInfo(record: MapRecord, { revision }: MapDocument): SaveInfo {
  const { changedAt, fileSavedAt, fileSavedRevision } = record;
  return {
    revision,
    changedAt,
    fileSavedAt,
    isFileCurrent: fileSavedRevision === revision,
  };
}

function readTitle({ document }: MapRecord): string | undefined {
  const title = (document as { title?: unknown } | null | undefined)?.title;
  return typeof title === 'string' ? title : undefined;
}

function listItem(record: MapRecord): MapListItem {
  try {
    const document = parseDocument(record.document);
    return {
      status: 'ok',
      id: record.id,
      title: document.title,
      peopleCount: document.people.length,
      info: saveInfo(record, document),
    };
  } catch (error) {
    if (!(error instanceof StorageError)) throw error;
    return {
      status: 'unreadable',
      id: record.id,
      title: readTitle(record),
      code: error.code,
    };
  }
}

function lastChanged(item: MapListItem): number {
  return item.status === 'ok' ? item.info.changedAt : -Infinity;
}

const toBlob = ({ bytes, type }: PhotoRecord) => new Blob([bytes], { type });

const photosOf = (mapId: MapId) => IDBKeyRange.bound([mapId], [mapId, []]);

async function toPhotoRecord(
  mapId: MapId,
  photoId: PhotoId,
  photo: Blob
): Promise<PhotoRecord> {
  return { mapId, photoId, type: photo.type, bytes: await photo.arrayBuffer() };
}

export interface MapStorageOptions {
  readonly databaseName?: string;
  readonly now?: () => number;
}

export type MapStorage = ReturnType<typeof createMapStorage>;

/** The app uses the shared `mapStorage`; tests create their own. */
export function createMapStorage({
  databaseName = 'people-map',
  now = Date.now,
}: MapStorageOptions = {}) {
  const database = createDatabase(databaseName);

  async function writeDocument(
    transaction: Transaction<'readwrite'>,
    record: MapRecord,
    document: MapDocument
  ): Promise<SaveInfo> {
    const saved = parseDocument(withRevision(document, document.revision + 1));
    const next = { ...record, document: saved, changedAt: now() };
    await transaction.objectStore('maps').put(next);
    return saveInfo(next, saved);
  }

  /**
   * Undo needs removed photos until the last tab with this map is closed. A
   * failure is harmless: the next time the map opens or closes, it runs again.
   */
  async function removeUnusedPhotos(mapId: MapId): Promise<void> {
    const cleanUp = () =>
      database.run('readwrite', async transaction => {
        const record = await transaction.objectStore('maps').get(mapId);
        if (!record) return;
        const used = new Set(
          parseDocument(record.document).people.map(person => person.photoId)
        );
        const photos = transaction.objectStore('photos');
        const keys = await photos.getAllKeys(photosOf(mapId));
        const unused = keys.filter(([, photoId]) => !used.has(photoId));
        await Promise.all(unused.map(key => photos.delete(key)));
      });
    try {
      await whenNotOpen(mapId, cleanUp);
    } catch (error) {
      if (!(error instanceof StorageError)) throw error;
    }
  }

  async function loadMap(mapId: MapId): Promise<StoredMap> {
    return database.run('readonly', async transaction => {
      const record = await transaction.objectStore('maps').get(mapId);
      assertRecord(record, mapId);
      const document = parseDocument(record.document);
      const photos = await transaction
        .objectStore('photos')
        .getAll(photosOf(mapId));
      return {
        document,
        info: saveInfo(record, document),
        photos: new Map(photos.map(photo => [photo.photoId, toBlob(photo)])),
      };
    });
  }

  return {
    /** Last changed first. Unreadable maps are listed too, so they can be deleted. */
    async listMaps(): Promise<readonly MapListItem[]> {
      const records = await database.run('readonly', transaction =>
        transaction.objectStore('maps').getAll()
      );
      return records
        .map(listItem)
        .sort((a, b) => lastChanged(b) - lastChanged(a));
    },

    /**
     * Stores the map and its photos together, at revision 0. The id must be new
     * and random: a tab with a deleted map of the same id could overwrite it.
     */
    async createMap(
      document: MapDocument,
      photos: Photos = new Map()
    ): Promise<SaveInfo> {
      const created = parseDocument(withRevision(document, 0));
      const record = { id: created.id, document: created, changedAt: now() };
      const photoRecords = await Promise.all(
        [...photos].map(([photoId, photo]) =>
          toPhotoRecord(created.id, photoId, photo)
        )
      );
      await database.run('readwrite', async transaction => {
        await transaction.objectStore('maps').add(record);
        const store = transaction.objectStore('photos');
        await Promise.all(photoRecords.map(photo => store.add(photo)));
      });
      return saveInfo(record, created);
    },

    /** For reading a map once, such as for an export. The editor uses `openMap`. */
    loadMap,

    /** Keeps every photo of the map until all tabs have closed their session. */
    async openMap(mapId: MapId): Promise<MapSession> {
      await removeUnusedPhotos(mapId);
      const release = await holdSession(mapId);
      try {
        const stored = await loadMap(mapId);
        return {
          ...stored,
          async close({ keepPhotos = false } = {}) {
            await release();
            if (!keepPhotos) await removeUnusedPhotos(mapId);
          },
        };
      } catch (error) {
        await release();
        throw error;
      }
    },

    /**
     * `document.revision` must be the revision last loaded or saved. The result
     * holds the new one. Prefer `createAutosave`, which keeps track of it.
     */
    async saveMap(document: MapDocument): Promise<SaveInfo> {
      return database.run('readwrite', async transaction => {
        const record = await transaction.objectStore('maps').get(document.id);
        assertRecord(record, document.id);
        const { revision } = parseDocument(record.document);
        if (revision !== document.revision) {
          throw new StorageError(
            'stale',
            `The stored map has revision ${revision}, not ${document.revision}.`
          );
        }
        return writeDocument(transaction, record, document);
      });
    },

    /** Throws a `ModelError` when the title is not valid. */
    async renameMap(mapId: MapId, title: string): Promise<SaveInfo> {
      return database.run('readwrite', async transaction => {
        const record = await transaction.objectStore('maps').get(mapId);
        assertRecord(record, mapId);
        const renamed = renameMap(parseDocument(record.document), title);
        return writeDocument(transaction, record, renamed);
      });
    },

    /** Call it with the revision that was written to the project file. */
    async markSavedToFile(mapId: MapId, revision: number): Promise<SaveInfo> {
      return database.run('readwrite', async transaction => {
        const record = await transaction.objectStore('maps').get(mapId);
        assertRecord(record, mapId);
        const next = {
          ...record,
          fileSavedAt: now(),
          fileSavedRevision: revision,
        };
        await transaction.objectStore('maps').put(next);
        return saveInfo(next, parseDocument(record.document));
      });
    },

    /** Also deletes its photos. Deleting a map that is already gone is fine. */
    async deleteMap(mapId: MapId): Promise<void> {
      await database.run('readwrite', async transaction => {
        await transaction.objectStore('maps').delete(mapId);
        await transaction.objectStore('photos').delete(photosOf(mapId));
      });
    },

    async deleteEverything(): Promise<void> {
      await database.run('readwrite', async transaction => {
        await transaction.objectStore('maps').clear();
        await transaction.objectStore('photos').clear();
      });
    },

    /** Stored photos never change: use a new id for a new or cropped photo. */
    async addPhoto(mapId: MapId, photoId: PhotoId, photo: Blob): Promise<void> {
      const photoRecord = await toPhotoRecord(mapId, photoId, photo);
      await database.run('readwrite', async transaction => {
        const record = await transaction.objectStore('maps').get(mapId);
        assertRecord(record, mapId);
        await transaction.objectStore('photos').add(photoRecord);
      });
    },

    /** Closes the connection; the next call opens it again. */
    close: () => database.close(),
  };
}

export const mapStorage = createMapStorage();
