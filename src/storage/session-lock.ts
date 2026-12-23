import type { MapId } from '@/model';
import { toStorageError } from './errors';

const lockName = (mapId: MapId) => `people-map:session:${mapId}`;

/** Marks the map as open in this tab. The browser releases it when the tab goes away. */
export async function holdSession(mapId: MapId): Promise<() => Promise<void>> {
  let release = () => {};
  const released = new Promise<void>(resolve => {
    release = resolve;
  });
  let lock: Promise<unknown> = Promise.resolve();
  await new Promise<void>((resolve, reject) => {
    lock = navigator.locks.request(lockName(mapId), { mode: 'shared' }, () => {
      resolve();
      return released;
    });
    lock.catch(error => reject(toStorageError(error)));
  });
  return async () => {
    release();
    await lock;
  };
}

/** Does nothing while any tab has the map open. */
export async function whenNotOpen(
  mapId: MapId,
  work: () => Promise<void>
): Promise<void> {
  try {
    await navigator.locks.request(
      lockName(mapId),
      { ifAvailable: true },
      async lock => {
        if (lock) await work();
      }
    );
  } catch (error) {
    throw toStorageError(error);
  }
}
