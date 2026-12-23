import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  createFamilyIndex,
  LIMITS,
  type MapDocument,
  parseMapDocument,
} from '@/model';
import { createSampleMap, SAMPLE_PHOTO_URLS } from '.';
import { FIXTURES } from './fixtures';

const fixtures: [string, MapDocument][] = Object.entries(FIXTURES);
const sample = createSampleMap('my-map');
const family = createFamilyIndex(sample);

const names = (people: readonly { person: { id: string } }[]) =>
  people.map(({ person }) => person.id);
const groupsOf = (document: MapDocument, personId: string) =>
  document.memberships.filter(member => member.personId === personId);

describe.each(fixtures)('%s', (_, document) => {
  it('passes the validation of the model unchanged', () => {
    const result = parseMapDocument(document);
    expect(result).toEqual({ ok: true, document });
  });

  it('only uses photos that exist', () => {
    const missing = document.people.filter(
      ({ photoId }) => photoId && !SAMPLE_PHOTO_URLS.has(photoId)
    );
    expect(missing).toEqual([]);
  });
});

describe('sample map', () => {
  it('has the given id, 25 people and an A3 landscape page', () => {
    expect(sample.id).toBe('my-map');
    expect(sample.people).toHaveLength(25);
    expect(sample.page).toMatchObject({
      paper: 'a3',
      orientation: 'landscape',
    });
  });

  it('has both sets of grandparents', () => {
    expect(names(family.parentsOf('peter'))).toEqual(['arthur', 'edith']);
    expect(names(family.parentsOf('susan'))).toEqual(['harold', 'margaret']);
  });

  it('has divorced parents, a new partner and a half-sibling', () => {
    expect(
      family
        .partnersOf('peter')
        .map(({ person, link }) => [person.id, link.type])
    ).toEqual([
      ['susan', 'divorced'],
      ['diane', 'married'],
    ]);
    expect(
      family
        .siblingsOf('clara')
        .map(({ person, sharedParentIds }) => [person.id, sharedParentIds])
    ).toEqual([
      ['hannah', ['peter', 'susan']],
      ['oliver', ['peter']],
    ]);
  });

  it('has a partner with parents and a sister', () => {
    expect(names(family.partnersOf('clara'))).toEqual(['daniel']);
    expect(names(family.parentsOf('daniel'))).toEqual(['george', 'helen']);
    expect(names(family.siblingsOf('daniel'))).toEqual(['lucy']);
  });

  it('has two groups of friends and one of colleagues', () => {
    expect(sample.groups.map(({ type }) => type)).toEqual([
      'friends',
      'friends',
      'work',
    ]);
  });

  it('has one person in two groups and one without a photo', () => {
    const inTwo = sample.people.filter(
      ({ id }) => groupsOf(sample, id).length === 2
    );
    const withoutPhoto = sample.people.filter(({ photoId }) => !photoId);
    expect(inTwo.map(({ id }) => id)).toEqual(['james']);
    expect(withoutPhoto.map(({ id }) => id)).toEqual(['mark']);
  });
});

describe('avatars', () => {
  it('has one 512 px WebP file per photo and no others', async () => {
    const files = await readdir(new URL('./avatars/', import.meta.url));
    const used = sample.people.flatMap(({ photoId }) => photoId ?? []);
    expect([...SAMPLE_PHOTO_URLS.keys()].sort()).toEqual(used.sort());
    expect(files.filter(file => file.endsWith('.webp')).sort()).toEqual(
      used.map(photoId => `${photoId.replace('sample-', '')}.webp`)
    );
    for (const url of SAMPLE_PHOTO_URLS.values()) {
      const bytes = await readFile(fileURLToPath(url));
      expect(bytes.toString('latin1', 0, 4)).toBe('RIFF');
      expect(bytes.toString('latin1', 8, 16)).toBe('WEBPVP8X');
      expect(bytes.readUIntLE(24, 3) + 1).toBe(512);
      expect(bytes.readUIntLE(27, 3) + 1).toBe(512);
    }
  });
});

describe('stress fixtures', () => {
  it('has maps with exactly 1 and 60 people', () => {
    expect(FIXTURES.onePerson.people).toHaveLength(1);
    expect(FIXTURES.sixtyPeople.people).toHaveLength(60);
  });

  it('has names up to the longest the model allows', () => {
    const lengths = FIXTURES.longNames.people.map(({ name }) => name.length);
    expect(Math.max(...lengths)).toBe(LIMITS.shortText);
  });

  it('has different people with the same name', () => {
    const { people } = FIXTURES.duplicateNames;
    expect(new Set(people.map(({ name }) => name)).size).toBe(1);
  });

  it('knows at most one parent of everyone in the one-parent map', () => {
    const { parentsOf } = createFamilyIndex(FIXTURES.oneKnownParent);
    expect(
      FIXTURES.oneKnownParent.people.map(({ id }) => parentsOf(id).length)
    ).toEqual([1, 1, 0, 1, 1]);
  });

  it('has remarried parents with half- and step-siblings', () => {
    const index = createFamilyIndex(FIXTURES.remarriedParents);
    expect(index.stepParentsOf('center').map(({ id }) => id)).toEqual([
      'stepmother',
      'stepfather',
    ]);
    expect(names(index.siblingsOf('center'))).toEqual([
      'sister',
      'half-brother',
      'half-sister',
      'stepsister', // Through the step link of the stepfather.
    ]);
    expect(index.stepSiblingsOf('center').map(({ id }) => id)).toEqual([
      'stepbrother',
    ]);
  });

  it('has siblings joined only by sibling links', () => {
    const { linkedSiblingsOf, parentsOf } = createFamilyIndex(
      FIXTURES.linkedSiblings
    );
    expect(linkedSiblingsOf('center').map(({ id }) => id)).toEqual([
      'sister',
      'brother',
    ]);
    expect(parentsOf('center')).toEqual([]);
  });

  it('has relatives who are also colleagues', () => {
    const document = FIXTURES.relativeColleague;
    const index = createFamilyIndex(document);
    expect(names(index.siblingsOf('center'))).toEqual(['sister']);
    expect(groupsOf(document, 'sister')).toHaveLength(2);
    expect(groupsOf(document, 'cousin')).toHaveLength(1);
    expect(groupsOf(document, 'colleague')).toEqual([
      { personId: 'colleague', groupId: 'bakery', primary: false },
      { personId: 'colleague', groupId: 'choir', primary: true },
    ]);
  });

  it('has people who have died, with and without a photo', () => {
    const deceased = FIXTURES.deceasedPeople.people.filter(
      person => person.deceased
    );
    expect(deceased).toHaveLength(6);
    expect(deceased.filter(({ photoId }) => photoId)).toHaveLength(1);
  });
});
