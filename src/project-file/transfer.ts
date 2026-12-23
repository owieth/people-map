import type { MapDocument, MapId } from '@/model';
import {
  type MapStorage,
  mapStorage,
  type Photos,
  StorageError,
} from '@/storage';
import { readProjectFile, usedPhotoIds, writeProjectFile } from './format';

type ImportStorage = Pick<MapStorage, 'createMap' | 'markSavedToFile'>;
type ExportStorage = Pick<MapStorage, 'loadMap'>;

/**
 * Always makes a new map. Rejects with a `ProjectFileError` or a `StorageError`;
 * either way nothing is stored.
 */
export async function importProjectFile(
  file: Blob,
  storage: ImportStorage = mapStorage
): Promise<MapId> {
  const { document, photos } = await readProjectFile(file);
  const id = crypto.randomUUID();
  const { revision } = await storage.createMap({ ...document, id }, photos);
  try {
    // It is the same as the file, so there is nothing to remind the user of.
    await storage.markSavedToFile(id, revision);
  } catch (error) {
    if (!(error instanceof StorageError)) throw error;
  }
  return id;
}

export interface ProjectFileDownload {
  readonly name: string;
  readonly content: Blob;
  /** Of people whose photo is no longer in this browser. */
  readonly lostPhotoCount: number;
}

async function loadPhotos(
  mapId: MapId,
  storage: ExportStorage
): Promise<Photos> {
  try {
    return (await storage.loadMap(mapId)).photos;
  } catch (error) {
    // The map was deleted in another tab, but this one can still save its text.
    if (error instanceof StorageError && error.code === 'not-found')
      return new Map();
    throw error;
  }
}

/**
 * Takes the document from the editor and only the photos from storage, so a file
 * can be made even when the latest edits cannot be stored.
 * Rejects with a `StorageError`.
 */
export async function createProjectFile(
  document: MapDocument,
  storage: ExportStorage = mapStorage
): Promise<ProjectFileDownload> {
  const photos = await loadPhotos(document.id, storage);
  const lost = [...usedPhotoIds(document)].filter(id => !photos.has(id));
  return {
    name: projectFileName(document.title),
    content: await writeProjectFile({ document, photos }),
    lostPhotoCount: lost.length,
  };
}

export function projectFileName(title: string): string {
  const allowed = title.replace(/[\p{C}\s\\/:*?"<>|]+/gu, ' ');
  const short = [...allowed.replace(/^[.\s]+/, '')]
    .slice(0, 60)
    .join('')
    .trim();
  return `${short || 'Map'}.people-map.json`;
}
