import { z } from 'zod';
import {
  LIMITS,
  type MapDocument,
  parseMapDocument,
  type PhotoId,
} from '@/model';
import type { Photos } from '@/storage';
import { fromBase64, toBase64 } from './base64';
import { ProjectFileError } from './errors';
import { PHOTO_TYPES, readImageHeader } from './image-header';

const FORMAT = 'people-map';
/** Of the file around the map; the map has its own `schemaVersion`. */
const FORMAT_VERSION = 1;

/** Room for the most people a map can hold, each with a photo. */
export const MAX_FILE_SIZE = 300 * 1024 * 1024;
/** The app stores about 512 px. A small file can hold a picture that fills the memory. */
const MAX_PHOTO_SIDE = 2048;

export interface ProjectFile {
  readonly document: MapDocument;
  readonly photos: Photos;
}

const headerSchema = z.object({
  format: z.literal(FORMAT),
  formatVersion: z.int().min(1),
});

const photoSchema = z.object({
  id: z.string(),
  type: z.enum(PHOTO_TYPES),
  data: z.string(),
});

const bodySchema = z.object({
  map: z.unknown(),
  photos: z.array(photoSchema).max(LIMITS.people),
});

type FilePhoto = z.infer<typeof photoSchema>;

export const usedPhotoIds = (document: MapDocument): ReadonlySet<PhotoId> =>
  new Set(document.people.flatMap(({ photoId }) => photoId ?? []));

/** Leaves out photos nobody on the map uses, such as those kept for undo. */
export async function writeProjectFile({
  document,
  photos,
}: ProjectFile): Promise<Blob> {
  const used = usedPhotoIds(document);
  const usedPhotos = [...photos].filter(([id]) => used.has(id));
  const file = {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    map: {
      ...document,
      // A lost photo must not make the whole file invalid.
      people: document.people.map(({ photoId, ...person }) =>
        photoId && photos.has(photoId) ? { ...person, photoId } : person
      ),
    },
    photos: await Promise.all(
      usedPhotos.map(async ([id, photo]) => ({
        id,
        type: photo.type,
        data: toBase64(new Uint8Array(await photo.arrayBuffer())),
      }))
    ),
  };
  return new Blob([JSON.stringify(file)], { type: 'application/json' });
}

function damaged(reason: string, cause?: unknown): ProjectFileError {
  return new ProjectFileError('damaged', reason, { cause });
}

async function readText(file: Blob): Promise<string> {
  if (file.size > MAX_FILE_SIZE)
    throw new ProjectFileError('too-large', `The file has ${file.size} bytes.`);
  try {
    return await file.text();
  } catch (error) {
    throw new ProjectFileError('unreadable', 'Reading failed.', {
      cause: error,
    });
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new ProjectFileError('not-a-project-file', 'Not valid JSON.', {
      cause: error,
    });
  }
}

async function canDecode(photo: Blob): Promise<boolean> {
  try {
    (await createImageBitmap(photo)).close();
    return true;
  } catch {
    return false;
  }
}

async function readPhoto({ id, type, data }: FilePhoto): Promise<Blob> {
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = fromBase64(data);
  } catch (error) {
    throw damaged(`Photo ${id} is not base64.`, error);
  }
  const header = readImageHeader(bytes);
  if (header?.type !== type) throw damaged(`Photo ${id} is not ${type}.`);
  const sides = [header.width, header.height];
  if (sides.some(side => side < 1 || side > MAX_PHOTO_SIDE))
    throw damaged(`Photo ${id} measures ${sides.join(' × ')}.`);
  const photo = new Blob([bytes], { type });
  if (!(await canDecode(photo))) throw damaged(`Photo ${id} does not decode.`);
  return photo;
}

/** One after the other, so only one decoded picture is in memory. */
async function readPhotos(
  list: readonly FilePhoto[],
  document: MapDocument
): Promise<Photos> {
  const used = usedPhotoIds(document);
  const photos = new Map<PhotoId, Blob>();
  for (const photo of list) {
    if (!used.has(photo.id)) throw damaged(`Nobody uses photo ${photo.id}.`);
    if (photos.has(photo.id)) throw damaged(`Photo ${photo.id} is twice.`);
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    photos.set(photo.id, await readPhoto(photo));
  }
  for (const id of used) {
    if (!photos.has(id)) throw damaged(`Photo ${id} is missing.`);
  }
  return photos;
}

/** Rejects with a `ProjectFileError` unless everything in the file is valid. */
export async function readProjectFile(file: Blob): Promise<ProjectFile> {
  const content = parseJson(await readText(file));
  const header = headerSchema.safeParse(content);
  if (!header.success)
    throw new ProjectFileError('not-a-project-file', header.error.message);
  if (header.data.formatVersion > FORMAT_VERSION)
    throw new ProjectFileError('newer-version', 'Newer file format.');

  const body = bodySchema.safeParse(content);
  if (!body.success) throw damaged(body.error.message);
  const map = parseMapDocument(body.data.map);
  if (!map.ok) {
    throw new ProjectFileError(
      map.code === 'newer-version' ? 'newer-version' : 'damaged',
      map.reason
    );
  }
  return {
    document: map.document,
    photos: await readPhotos(body.data.photos, map.document),
  };
}
