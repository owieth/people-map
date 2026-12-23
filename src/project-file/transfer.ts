import type { MapId } from '@/model';
import {
  type MapStorage,
  mapStorage,
  type SaveInfo,
  StorageError,
} from '@/storage';
import { readProjectFile, writeProjectFile } from './format';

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
  readonly revision: SaveInfo['revision'];
}

/** Of the map as it is stored, so save it first. Rejects with a `StorageError`. */
export async function createProjectFile(
  mapId: MapId,
  storage: ExportStorage = mapStorage
): Promise<ProjectFileDownload> {
  const { document, photos } = await storage.loadMap(mapId);
  return {
    name: projectFileName(document.title),
    content: await writeProjectFile({ document, photos }),
    revision: document.revision,
  };
}

export function projectFileName(title: string): string {
  const allowed = title.replace(/[\p{C}\\/:*?"<>|]+/gu, ' ');
  const short = [...allowed.replace(/^[.\s]+/, '')]
    .slice(0, 60)
    .join('')
    .trim();
  return `${short || 'Map'}.people-map.json`;
}
