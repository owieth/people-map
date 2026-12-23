import 'fake-indexeddb/auto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { IDBObjectStore } from 'fake-indexeddb';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type MapDocument, type PhotoId, updatePerson } from '@/model';
import { SAMPLE_PHOTO_URLS } from '@/sample';
import { FIXTURES } from '@/sample/fixtures';
import { createMapStorage, type MapStorage, StorageError } from '@/storage';
import { fileStatusText } from './file-status';
import { MAX_FILE_SIZE, readProjectFile, writeProjectFile } from './format';
import {
  createProjectFile,
  importProjectFile,
  projectFileName,
} from './transfer';

let databaseName: string;
let storage: MapStorage;
let samplePhotos: ReadonlyMap<PhotoId, Blob>;

async function readSamplePhoto(url: string): Promise<Blob> {
  const bytes = await readFile(fileURLToPath(url));
  return new Blob([new Uint8Array(bytes)], { type: 'image/webp' });
}

async function loadSamplePhotos(): Promise<ReadonlyMap<PhotoId, Blob>> {
  const entries = [...SAMPLE_PHOTO_URLS].map(
    async ([id, url]) => [id, await readSamplePhoto(url)] as const
  );
  return new Map(await Promise.all(entries));
}

async function photoContents(photos: ReadonlyMap<PhotoId, Blob>) {
  const entries = [...photos].map(async ([id, photo]) => ({
    id,
    type: photo.type,
    base64: Buffer.from(await photo.arrayBuffer()).toString('base64'),
  }));
  const contents = await Promise.all(entries);
  return contents.sort((a, b) => a.id.localeCompare(b.id));
}

async function countRecords(): Promise<number> {
  const database = await openDB(databaseName);
  const counts = await Promise.all(
    [...database.objectStoreNames].map(name => database.count(name))
  );
  database.close();
  return counts.reduce((sum, count) => sum + count, 0);
}

beforeEach(async () => {
  // Node has no image decoder. The browser tests use the real one.
  vi.stubGlobal('createImageBitmap', async () => ({ close() {} }));
  databaseName = crypto.randomUUID();
  storage = createMapStorage({ databaseName });
  samplePhotos ??= await loadSamplePhotos();
  await storage.listMaps(); // Creates the database.
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await storage.close();
});

describe('export, delete and import', () => {
  it('restores the sample with every photo byte, as a new map', async () => {
    await storage.createMap(FIXTURES.sample, samplePhotos);
    const { content } = await createProjectFile(FIXTURES.sample, storage);
    await storage.deleteEverything();
    expect(await countRecords()).toBe(0);

    const id = await importProjectFile(content, storage);
    const restored = await storage.loadMap(id);

    expect(id).not.toBe('sample');
    expect(restored.document).toEqual({ ...FIXTURES.sample, id });
    expect(restored.photos.size).toBe(24);
    expect(await photoContents(restored.photos)).toEqual(
      await photoContents(samplePhotos)
    );
  });

  it.each(Object.entries(FIXTURES))(
    'restores the fixture %s',
    async (_, document) => {
      const photos = new Map(
        [...samplePhotos].filter(([id]) =>
          document.people.some(({ photoId }) => photoId === id)
        )
      );
      const file = await writeProjectFile({ document, photos });
      const restored = await readProjectFile(file);
      expect(restored.document).toEqual(document);
      expect(await photoContents(restored.photos)).toEqual(
        await photoContents(photos)
      );
    }
  );

  it('never overwrites a map, however often the file is imported', async () => {
    await storage.createMap(FIXTURES.sample, samplePhotos);
    await storage.renameMap('sample', 'Renamed later');
    const file = await writeProjectFile({
      document: FIXTURES.sample,
      photos: samplePhotos,
    });
    const ids = [
      'sample',
      await importProjectFile(file, storage),
      await importProjectFile(file, storage),
    ];
    expect(new Set(ids).size).toBe(3);
    expect(await storage.listMaps()).toHaveLength(3);
    const { document } = await storage.loadMap('sample');
    expect(document.title).toBe('Renamed later');
  });

  it('starts an import at revision 0, already saved to a file', async () => {
    const file = await writeProjectFile({
      document: { ...FIXTURES.onePerson, revision: 41 },
      photos: new Map(),
    });
    const { info } = await storage.loadMap(
      await importProjectFile(file, storage)
    );
    expect(info).toMatchObject({ revision: 0, isFileCurrent: true });
  });
});

/** The person in the middle and their mother. */
const pair = FIXTURES.oneKnownParent;
const withPhotos = (...photoIds: string[]): MapDocument =>
  photoIds.reduce(
    (document, photoId, index) =>
      updatePerson(document, ['center', 'mother'][index], { photoId }),
    pair
  );
const samplePhoto = () => samplePhotos.get('sample-clara') ?? new Blob();

describe('photos in the file', () => {
  it('keeps one photo two people share as one', async () => {
    const document = withPhotos('shared', 'shared');
    const photos = new Map([['shared', samplePhoto()]]);
    const file = await writeProjectFile({ document, photos });
    expect(JSON.parse(await file.text()).photos).toHaveLength(1);
    const restored = await readProjectFile(file);
    expect(restored.document).toEqual(document);
    expect(await photoContents(restored.photos)).toEqual(
      await photoContents(photos)
    );
  });

  it('keeps identical photos with different ids apart', async () => {
    const photos = new Map([
      ['a', samplePhoto()],
      ['b', samplePhoto()],
    ]);
    const file = await writeProjectFile({
      document: withPhotos('a', 'b'),
      photos,
    });
    const restored = await readProjectFile(file);
    expect(await photoContents(restored.photos)).toEqual(
      await photoContents(photos)
    );
  });

  it('leaves out removed photos', async () => {
    const file = await writeProjectFile({
      document: withPhotos('a'),
      photos: new Map([
        ['a', samplePhoto()],
        ['removed', samplePhoto()],
      ]),
    });
    expect([...(await readProjectFile(file)).photos.keys()]).toEqual(['a']);
  });

  it('still makes a valid file when a photo was lost', async () => {
    const file = await writeProjectFile({
      document: withPhotos('lost'),
      photos: new Map(),
    });
    expect((await readProjectFile(file)).document).toEqual(pair);
  });
});

const base64 = (text: string | Uint8Array) =>
  Buffer.from(text).toString('base64');
const PNG_HEADER = '\x89PNG\r\n\x1a\n\0\0\0\rIHDR';
const png = (...size: number[]) =>
  base64(Buffer.from(PNG_HEADER + String.fromCharCode(...size), 'latin1'));
const SVG = base64('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');

interface FileContent {
  format: unknown;
  formatVersion: unknown;
  map: Record<string, unknown>;
  photos: Record<string, unknown>[];
}

/** A good file with one photo, changed before it is written. */
async function changedFile(
  change: (content: FileContent) => unknown
): Promise<Blob> {
  const file = await writeProjectFile({
    document: withPhotos('face'),
    photos: new Map([['face', samplePhoto()]]),
  });
  const content = JSON.parse(await file.text());
  return new Blob([JSON.stringify(change(content) ?? content)]);
}

const changedPhoto = (photo: object) =>
  changedFile(({ photos }) => void Object.assign(photos[0], photo));
const changedMap = (map: object) =>
  changedFile(content => void Object.assign(content.map, map));

describe('a file that cannot be imported', () => {
  const FILES: readonly [string, string, () => Promise<Blob>][] = [
    ['an empty file', 'not-a-project-file', async () => new Blob()],
    [
      'other JSON',
      'not-a-project-file',
      async () => new Blob(['{"name":"people-map"}']),
    ],
    ['a list', 'not-a-project-file', async () => new Blob(['[]'])],
    ['null', 'not-a-project-file', async () => new Blob(['null'])],
    ['a picture', 'not-a-project-file', async () => samplePhoto()],
    [
      'extremely nested JSON',
      'not-a-project-file',
      async () => new Blob(['['.repeat(5_000_000)]),
    ],
    [
      'a newer schema version',
      'newer-version',
      () => changedMap({ schemaVersion: 2 }),
    ],
    [
      'a newer file format with other fields',
      'newer-version',
      async () => new Blob(['{"format":"people-map","formatVersion":2}']),
    ],
    [
      'no map',
      'damaged',
      () => changedFile(content => ({ ...content, map: undefined })),
    ],
    [
      'no photos',
      'damaged',
      () => changedFile(content => ({ ...content, photos: undefined })),
    ],
    [
      'a broken rule of the model',
      'damaged',
      () => changedMap({ centerPersonId: 'nobody' }),
    ],
    [
      'an ancestor cycle',
      'damaged',
      () =>
        changedMap({
          parentLinks: [
            { id: 'a', parentId: 'center', childId: 'mother', type: 'step' },
            { id: 'b', parentId: 'mother', childId: 'center', type: 'step' },
          ],
        }),
    ],
    [
      'a photo of another type than stated',
      'damaged',
      () => changedPhoto({ type: 'image/png' }),
    ],
    [
      'an SVG stated as an SVG',
      'damaged',
      () => changedPhoto({ type: 'image/svg+xml', data: SVG }),
    ],
    [
      'an SVG disguised as a photo',
      'damaged',
      () => changedPhoto({ data: SVG }),
    ],
    [
      'a photo that is not base64',
      'damaged',
      () => changedPhoto({ data: '<script>' }),
    ],
    ['an empty photo', 'damaged', () => changedPhoto({ data: '' })],
    [
      'a photo with a huge size',
      'damaged',
      () =>
        changedPhoto({
          type: 'image/png',
          data: png(0, 1, 0, 0, 0, 0, 0, 1),
        }),
    ],
    [
      'a photo without a size',
      'damaged',
      () =>
        changedPhoto({
          type: 'image/png',
          data: png(0, 0, 0, 0, 0, 0, 0, 1),
        }),
    ],
    [
      'the same photo twice',
      'damaged',
      () => changedFile(({ photos }) => void photos.push(photos[0])),
    ],
    [
      'a missing photo',
      'damaged',
      () => changedFile(({ photos }) => void photos.pop()),
    ],
    [
      'a photo nobody uses',
      'damaged',
      () =>
        changedFile(
          ({ photos }) => void photos.push({ ...photos[0], id: '__proto__' })
        ),
    ],
  ];

  it.each(FILES)('leaves nothing behind: %s', async (_, code, makeFile) => {
    const file = await makeFile();
    await expect(importProjectFile(file, storage)).rejects.toMatchObject({
      name: 'ProjectFileError',
      code,
    });
    expect(await countRecords()).toBe(0);
  });

  it('leaves nothing behind wherever the file was cut off', async () => {
    const text = await (await changedFile(() => undefined)).text();
    for (let part = 0; part < 50; part++) {
      const cut = text.slice(0, Math.floor((text.length * part) / 50));
      await expect(
        importProjectFile(new Blob([cut]), storage)
      ).rejects.toMatchObject({ code: 'not-a-project-file' });
    }
    expect(await countRecords()).toBe(0);
  });

  it('is not read when it is huge', async () => {
    const file = new Blob();
    vi.spyOn(file, 'size', 'get').mockReturnValue(MAX_FILE_SIZE + 1);
    const read = vi.spyOn(file, 'text');
    await expect(importProjectFile(file, storage)).rejects.toMatchObject({
      code: 'too-large',
    });
    expect(read).not.toHaveBeenCalled();
    expect(await countRecords()).toBe(0);
  });

  it('is explained when the browser cannot read it', async () => {
    const file = new Blob();
    vi.spyOn(file, 'text').mockRejectedValue(
      new DOMException('Gone', 'NotFoundError')
    );
    await expect(importProjectFile(file, storage)).rejects.toMatchObject({
      code: 'unreadable',
    });
  });
});

it('ignores "__proto__" and unknown keys', async () => {
  const text = await (await changedFile(() => undefined)).text();
  const evil = '"__proto__":{"polluted":true,"deceased":true},"extra":1';
  const file = new Blob([
    text
      .replace(/^\{/, `{${evil},`)
      .replace('"map":{', `"map":{${evil},`)
      .replace('"people":[{', `"people":[{${evil},`)
      .replace('"photos":[{', `"photos":[{${evil},`),
  ]);
  expect((await file.text()).split('__proto__')).toHaveLength(5);

  const id = await importProjectFile(file, storage);
  const { document } = await storage.loadMap(id);
  expect(document).toEqual({ ...withPhotos('face'), id });
  expect(JSON.stringify(document)).not.toMatch(/polluted|extra|__proto__/);
  expect(Object.getPrototypeOf(document.people[0])).toBe(Object.prototype);
  expect('polluted' in {}).toBe(false);
});

describe('a failure while writing', () => {
  it.each(['maps', 'photos'])(
    'leaves nothing behind when the disk is full at the %s',
    async storeName => {
      const file = await changedFile(() => undefined);
      const { add } = IDBObjectStore.prototype;
      vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (
        this: IDBObjectStore,
        ...args: Parameters<IDBObjectStore['add']>
      ) {
        if (this.name === storeName)
          throw new DOMException('Full', 'QuotaExceededError');
        return add.apply(this, args);
      });
      await expect(importProjectFile(file, storage)).rejects.toMatchObject({
        name: 'StorageError',
        code: 'full',
      });
      vi.restoreAllMocks();
      expect(await countRecords()).toBe(0);
    }
  );
});

describe('projectFileName', () => {
  it.each([
    ['Clara’s people', 'Clara’s people.people-map.json'],
    ['a/b\\c:d*e?f"g<h>i|j', 'a b c d e f g h i j.people-map.json'],
    ['../../etc', 'etc.people-map.json'],
    ['...', 'Map.people-map.json'],
    ['😀'.repeat(100), `${'😀'.repeat(60)}.people-map.json`],
  ])('makes a safe name from %j', (title, name) => {
    expect(projectFileName(title)).toBe(name);
  });
});

describe('the file of a map being edited', () => {
  const edited = updatePerson(FIXTURES.sample, 'clara', { job: 'Gardener' });

  it('has edits that could not be stored, with the stored photos', async () => {
    await storage.createMap(FIXTURES.sample, samplePhotos);
    const file = await createProjectFile(edited, storage);
    expect(file).toMatchObject({
      name: 'Clara’s people.people-map.json',
      lostPhotoCount: 0,
    });
    const { document, photos } = await readProjectFile(file.content);
    expect(document).toEqual(edited);
    expect(photos.size).toBe(24);
  });

  it('is made without photos after another tab deleted the map', async () => {
    const file = await createProjectFile(edited, storage);
    expect(file.lostPhotoCount).toBe(24);
    const { document } = await readProjectFile(file.content);
    expect(document.people).toHaveLength(25);
  });

  it('is made without photos when they cannot be read', async () => {
    const failure = new StorageError('unavailable', 'Broken');
    const broken = { loadMap: () => Promise.reject(failure) };
    const file = await createProjectFile(edited, broken);
    expect(file.lostPhotoCount).toBe(24);
  });
});

it('rejects a photo the browser cannot decode', async () => {
  const file = await changedFile(() => undefined);
  vi.stubGlobal('createImageBitmap', async () => {
    throw new DOMException('Broken', 'InvalidStateError');
  });
  await expect(importProjectFile(file, storage)).rejects.toMatchObject({
    code: 'damaged',
  });
  expect(await countRecords()).toBe(0);
});

it('says when the map was last in a file', () => {
  const saved = { revision: 3, changedAt: 0, isFileCurrent: true };
  const fileSavedAt = new Date(2026, 11, 23, 14, 5).getTime();
  expect([
    fileStatusText({ ...saved, isFileCurrent: false }),
    fileStatusText({ ...saved, fileSavedAt }),
    fileStatusText({ ...saved, fileSavedAt, isFileCurrent: false }),
  ]).toEqual([
    'Not in a file yet',
    'In a file since 23 Dec 2026, 14:05',
    'Changed since the file of 23 Dec 2026, 14:05',
  ]);
});
