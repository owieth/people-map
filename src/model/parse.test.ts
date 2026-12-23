import { describe, expect, it } from 'vitest';
import {
  addGroup,
  addMembership,
  addParentLink,
  addPartnerLink,
  addPerson,
  addSiblingLink,
  type MapDocument,
  ModelError,
  parseMapDocument,
  removeGroup,
  removeMembership,
  removePerson,
  SCHEMA_VERSION,
  setPrimaryGroup,
  updatePerson,
} from '.';
import { migrateDocument, MIGRATIONS } from './migrate';
import { applySteps, buildMap, deepFreeze } from './testing';

const valid = buildMap(
  doc =>
    addPerson(doc, { id: 'a', name: 'Anna', birthday: { month: 2, day: 29 } }),
  doc => addPerson(doc, { id: 'b', name: 'Ben' }),
  doc =>
    addParentLink(doc, {
      id: 'l1',
      parentId: 'a',
      childId: 'center',
      type: 'unknown',
    }),
  doc =>
    addPartnerLink(doc, { id: 'l2', personIds: ['a', 'b'], type: 'partner' }),
  doc => addSiblingLink(doc, { id: 'l3', personIds: ['b', 'center'] }),
  doc => addGroup(doc, { id: 'g', name: 'Work', type: 'work' }),
  doc => addMembership(doc, 'b', 'g')
);

function broken(changes: Record<string, unknown>) {
  return parseMapDocument({ ...valid, ...changes });
}

describe('parseMapDocument', () => {
  it('returns a valid document unchanged after a trip through JSON', () => {
    const file = JSON.stringify(valid);
    expect(parseMapDocument(JSON.parse(file))).toEqual({
      ok: true,
      document: valid,
    });
  });

  it('drops unknown fields and empty details', () => {
    const people = valid.people.map(person => ({
      ...person,
      job: '',
      secret: 1,
    }));
    expect(broken({ people, extra: true })).toEqual({
      ok: true,
      document: valid,
    });
  });

  it.each([
    null,
    undefined,
    1,
    'text',
    [],
    {},
    { schemaVersion: '1' },
    { schemaVersion: 0 },
  ])('says %j is not a map', input => {
    expect(parseMapDocument(input)).toMatchObject({
      ok: false,
      code: 'not-a-map',
    });
  });

  it('recognises a file from a newer version', () => {
    expect(broken({ schemaVersion: 2 })).toMatchObject({
      ok: false,
      code: 'newer-version',
    });
  });

  const [first, anna, ben] = valid.people;
  it.each<[string, Record<string, unknown>]>([
    ['a missing list', { groups: undefined }],
    ['a missing centre person', { centerPersonId: 'nobody' }],
    ['two people with one id', { people: [first, anna, ben, ben] }],
    [
      'an unsafe id',
      { people: [first, anna, ben, { id: '__proto__', name: 'X', order: 9 }] },
    ],
    [
      'an unreal birthday',
      { people: [first, { ...anna, birthday: { month: 2, day: 30 } }, ben] },
    ],
    [
      'a very long name',
      { people: [first, { ...anna, name: 'x'.repeat(201) }, ben] },
    ],
    [
      'an unknown link type',
      { parentLinks: [{ ...valid.parentLinks[0], type: 'robot' }] },
    ],
    [
      'a link to nobody',
      { parentLinks: [{ ...valid.parentLinks[0], parentId: 'nobody' }] },
    ],
    [
      'a self link',
      { partnerLinks: [{ ...valid.partnerLinks[0], personIds: ['a', 'a'] }] },
    ],
    [
      'a repeated link',
      {
        siblingLinks: [
          valid.siblingLinks[0],
          { id: 'l4', personIds: ['center', 'b'] },
        ],
      },
    ],
    [
      'an ancestor cycle',
      {
        parentLinks: [
          valid.parentLinks[0],
          { id: 'l5', parentId: 'center', childId: 'a', type: 'step' },
        ],
      },
    ],
    [
      'no primary group',
      { memberships: [{ personId: 'b', groupId: 'g', primary: false }] },
    ],
    [
      'two primary groups',
      {
        groups: [
          ...valid.groups,
          { id: 'g2', name: 'Two', type: 'other', order: 1 },
        ],
        memberships: [
          { personId: 'b', groupId: 'g', primary: true },
          { personId: 'b', groupId: 'g2', primary: true },
        ],
      },
    ],
    ['a revision that cannot grow', { revision: Number.MAX_SAFE_INTEGER }],
    [
      'an unknown group',
      { memberships: [{ personId: 'b', groupId: 'x', primary: true }] },
    ],
    ['too many people', { people: Array.from({ length: 1001 }, () => first) }],
  ])('rejects %s', (_, changes) => {
    expect(broken(changes)).toMatchObject({ ok: false, code: 'invalid' });
  });

  it('handles a very long line of ancestors', () => {
    const people = Array.from({ length: 1000 }, (_, index) => ({
      id: `p${index}`,
      name: 'P',
      order: 0,
    }));
    const parentLinks = people.slice(1).map(({ id }, index) => ({
      id: `l${index}`,
      parentId: `p${index}`,
      childId: id,
      type: 'unknown',
    }));
    const document = {
      ...buildMap(),
      centerPersonId: 'p0',
      people,
      parentLinks,
    };
    expect(parseMapDocument(document).ok).toBe(true);
  });
});

describe('migrateDocument', () => {
  const migrations = {
    1: (doc: object) => ({ ...doc, steps: ['one'] }),
    2: (doc: { steps?: unknown }) => ({
      ...doc,
      steps: [...(doc.steps as string[]), 'two'],
    }),
  };

  it("runs every step from the document's version, without changing the input", () => {
    const input = deepFreeze({ schemaVersion: 1 });
    expect(migrateDocument(input, migrations, 3)).toEqual({
      ok: true,
      document: { schemaVersion: 3, steps: ['one', 'two'] },
    });
  });

  it('reports damaged data a migration cannot handle', () => {
    const count = (doc: { people?: unknown }) => ({
      count: (doc.people as unknown[]).length,
    });
    expect(
      migrateDocument({ schemaVersion: 1, people: null }, { 1: count }, 2)
    ).toEqual({ ok: false, code: 'invalid' });
  });

  it('has a migration from every older version', () => {
    for (let version = 1; version < SCHEMA_VERSION; version += 1) {
      expect(MIGRATIONS[version]).toBeTypeOf('function');
    }
  });

  it('starts in the middle for a newer document', () => {
    expect(
      migrateDocument({ schemaVersion: 2, steps: [] }, migrations, 3)
    ).toMatchObject({
      document: { steps: ['two'] },
    });
  });
});

/** A small seeded generator, so a failure can be repeated. */
function createRandom(seed: number) {
  let state = seed;
  return (limit: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * limit);
  };
}

describe('any sequence of operations', () => {
  it.each([1, 2, 3, 4, 5])(
    'gives a map the parser accepts unchanged (seed %i)',
    seed => {
      const random = createRandom(seed);
      const anyPerson = () => `p${random(12)}`;
      const anyGroup = () => `g${random(4)}`;
      let next = 0;
      const newId = () => `id${next++}`;
      const operations: ((doc: MapDocument) => MapDocument)[] = [
        doc => addPerson(doc, { id: anyPerson(), name: 'Someone' }),
        doc => addPerson(doc, { id: anyPerson(), name: 'Someone' }),
        doc =>
          updatePerson(doc, anyPerson(), {
            job: random(2) ? 'Cook' : '',
            note: undefined,
          }),
        doc => removePerson(doc, anyPerson()),
        doc =>
          addParentLink(doc, {
            id: newId(),
            parentId: anyPerson(),
            childId: anyPerson(),
            type: 'biological',
          }),
        doc =>
          addPartnerLink(doc, {
            id: newId(),
            personIds: [anyPerson(), anyPerson()],
            type: 'married',
          }),
        doc =>
          addSiblingLink(doc, {
            id: newId(),
            personIds: [anyPerson(), anyPerson()],
          }),
        doc => addGroup(doc, { id: anyGroup(), name: 'Group', type: 'other' }),
        doc => removeGroup(doc, anyGroup()),
        doc => addMembership(doc, anyPerson(), anyGroup()),
        doc => addMembership(doc, anyPerson(), anyGroup()),
        doc => removeMembership(doc, anyPerson(), anyGroup()),
        doc => setPrimaryGroup(doc, anyPerson(), anyGroup()),
      ];
      let document = buildMap();
      let applied = 0;
      for (let step = 0; step < 400; step += 1) {
        const operation = operations[random(operations.length)]!;
        try {
          document = applySteps(document, operation);
          applied += 1;
        } catch (error) {
          if (!(error instanceof ModelError)) throw error;
        }
        expect(parseMapDocument(document)).toEqual({ ok: true, document });
      }
      expect(applied).toBeGreaterThan(50);
    }
  );
});
