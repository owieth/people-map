import {
  type DBSchema,
  type IDBPDatabase,
  type IDBPTransaction,
  openDB,
  type StoreNames,
} from 'idb';
import type { MapId, PhotoId } from '@/model';
import { StorageError, toStorageError } from './errors';

const DATABASE_VERSION = 1;

export interface MapRecord {
  readonly id: MapId;
  /** Unvalidated: read it through `parseMapDocument`. */
  readonly document: unknown;
  readonly changedAt: number;
  readonly fileSavedAt?: number;
  readonly fileSavedRevision?: number;
}

/**
 * Photos belong to one map, so importing the same file twice never shares them.
 * The bytes are stored instead of a `Blob`, which Safari rejects in private windows.
 */
export interface PhotoRecord {
  readonly mapId: MapId;
  readonly photoId: PhotoId;
  readonly type: string;
  readonly bytes: ArrayBuffer;
}

export interface Schema extends DBSchema {
  maps: { key: MapId; value: MapRecord };
  photos: { key: [MapId, PhotoId]; value: PhotoRecord };
}

type Stores = StoreNames<Schema>[];
export type Transaction<Mode extends IDBTransactionMode> = IDBPTransaction<
  Schema,
  Stores,
  Mode
>;

export interface Database {
  /** Everything in `work` is written, or nothing is. */
  run<Mode extends 'readonly' | 'readwrite', T>(
    mode: Mode,
    work: (transaction: Transaction<Mode>) => Promise<T>
  ): Promise<T>;
  close(): Promise<void>;
}

async function openDatabase(
  name: string,
  onClosed: () => void
): Promise<IDBPDatabase<Schema>> {
  try {
    return await openDB<Schema>(name, DATABASE_VERSION, {
      upgrade(database) {
        database.createObjectStore('maps', { keyPath: 'id' });
        database.createObjectStore('photos', {
          keyPath: ['mapId', 'photoId'],
        });
      },
      // Another tab needs a newer version of the database.
      blocking(_current, _blocked, event) {
        onClosed();
        (event.target as IDBDatabase).close();
      },
      terminated: onClosed,
    });
  } catch (error) {
    const isNewer =
      error instanceof DOMException && error.name === 'VersionError';
    throw new StorageError(
      isNewer ? 'newer-version' : 'unavailable',
      'The database could not be opened.',
      { cause: error }
    );
  }
}

export function createDatabase(name: string): Database {
  let connection: Promise<IDBPDatabase<Schema>> | undefined;

  function forget(opening: Promise<IDBPDatabase<Schema>>): void {
    if (connection === opening) connection = undefined;
  }

  function connect(): Promise<IDBPDatabase<Schema>> {
    if (connection) return connection;
    const opening = openDatabase(name, () => forget(opening));
    connection = opening;
    opening.catch(() => forget(opening));
    return opening;
  }

  async function begin<Mode extends 'readonly' | 'readwrite'>(
    mode: Mode
  ): Promise<Transaction<Mode>> {
    const opening = connect();
    const database = await opening;
    try {
      return database.transaction(['maps', 'photos'], mode);
    } catch (error) {
      const isClosed =
        error instanceof DOMException && error.name === 'InvalidStateError';
      if (!isClosed) throw error;
      // Browsers can drop a connection without saying so. Nothing was written yet.
      forget(opening);
      return (await connect()).transaction(['maps', 'photos'], mode);
    }
  }

  return {
    async run(mode, work) {
      let transaction: Transaction<typeof mode> | undefined;
      try {
        transaction = await begin(mode);
        const result = await work(transaction);
        await transaction.done;
        return result;
      } catch (error) {
        transaction?.done.catch(() => undefined);
        try {
          transaction?.abort();
        } catch {
          // It already ended by itself.
        }
        // A full disk can surface as an aborted transaction with the reason on it.
        throw toStorageError(transaction?.error ?? error);
      }
    },

    async close() {
      const closing = connection;
      connection = undefined;
      (await closing)?.close();
    },
  };
}
