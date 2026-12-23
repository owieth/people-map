import { describe, expect, it } from 'vitest';
import {
  addPerson,
  addSiblingLink,
  createFamilyIndex,
  type MapDocument,
  ModelError,
} from '@/model';
import { applySteps, buildMap } from '@/model/testing';
import { deriveRelationshipLabels } from '@/relationships';
import { FIXTURES } from '@/sample/fixtures';
import { readDraft, toDraft } from './birthday-draft';
import {
  addRelation,
  explainRejectedLink,
  leaveSiblings,
  type NewRelation,
} from './family-links';
import { namePeople } from './person-names';
import { describeRemoval } from './removal';

const nameAll = (map: MapDocument) =>
  namePeople(map, deriveRelationshipLabels(map));

describe('namePeople', () => {
  it.each(Object.entries(FIXTURES))(
    'gives everyone a different name in %s',
    (_, map) => {
      const names = [...nameAll(map).values()].map(({ full }) => full);
      expect(names).toHaveLength(map.people.length);
      expect(new Set(names).size).toBe(names.length);
    }
  );

  it('uses one detail, and more only for people who look the same', () => {
    const map = buildMap(
      current => addPerson(current, { id: 'a', name: 'Ada', job: 'Baker' }),
      current =>
        addPerson(current, {
          id: 'b',
          name: 'ada',
          job: 'Baker',
          location: 'Bern',
        }),
      current => addPerson(current, { id: 'c', name: 'Ben', job: 'Cook' }),
      current => addPerson(current, { id: 'd', name: 'Cleo' }),
      current => addPerson(current, { id: 'e', name: 'Cleo' })
    );
    const names = nameAll(map);
    expect(names.get('center')?.full).toBe('Center (In the middle)');
    expect(names.get('a')?.full).toBe('Ada (Baker)');
    expect(names.get('b')?.full).toBe('ada (Baker · Bern)');
    expect(names.get('c')?.full).toBe('Ben (Cook)');
    expect(names.get('d')?.full).toBe('Cleo (number 1)');
    expect(names.get('e')?.full).toBe('Cleo (number 2)');
  });
});

describe('family links', () => {
  const people = ['a', 'b', 'c', 'd'].reduce(
    (map, id) => addPerson(map, { id, name: id.toUpperCase() }),
    buildMap()
  );
  const siblingsOf = (map: MapDocument, id: string) =>
    createFamilyIndex(map)
      .linkedSiblingsOf(id)
      .map(person => person.id);
  const sibling: NewRelation = { kind: 'sibling' };

  it('adds each kind in the right direction', () => {
    const map = applySteps(
      people,
      current =>
        addRelation(current, 'center', 'a', {
          kind: 'parent',
          type: 'adoptive',
        }),
      current =>
        addRelation(current, 'center', 'b', { kind: 'child', type: 'step' }),
      current =>
        addRelation(current, 'center', 'c', {
          kind: 'partner',
          type: 'widowed',
        })
    );
    expect(map.parentLinks).toMatchObject([
      { parentId: 'a', childId: 'center', type: 'adoptive' },
      { parentId: 'center', childId: 'b', type: 'step' },
    ]);
    expect(map.partnerLinks).toMatchObject([
      { personIds: ['center', 'c'], type: 'widowed' },
    ]);
  });

  it('joins two groups of siblings, and lets one person leave', () => {
    const joined = applySteps(
      people,
      current => addRelation(current, 'a', 'b', sibling),
      current => addRelation(current, 'c', 'd', sibling),
      current => addRelation(current, 'a', 'c', sibling)
    );
    expect(joined.siblingLinks).toHaveLength(6);
    const left = leaveSiblings(joined, 'b');
    expect(siblingsOf(left, 'b')).toEqual([]);
    expect(siblingsOf(left, 'a')).toEqual(['c', 'd']);
  });

  function explain(map: MapDocument, relation: NewRelation) {
    try {
      addRelation(map, 'a', 'b', relation);
    } catch (error) {
      if (error instanceof ModelError)
        return explainRejectedLink(error, relation.kind, 'Ada', 'Ben');
    }
    return undefined;
  }

  it('explains a circle in the direction that was chosen', () => {
    const map = addRelation(people, 'a', 'b', {
      kind: 'child',
      type: 'unknown',
    });
    expect(explain(map, { kind: 'parent', type: 'biological' })).toMatch(
      /^Ben already comes after Ada/
    );
    const reversed = addRelation(people, 'a', 'b', {
      kind: 'parent',
      type: 'unknown',
    });
    expect(explain(reversed, { kind: 'child', type: 'biological' })).toMatch(
      /^Ada already comes after Ben/
    );
  });

  it.each<NewRelation>([
    { kind: 'parent', type: 'step' },
    { kind: 'partner', type: 'married' },
  ])('explains a second link of the kind $kind', relation => {
    const map = addRelation(people, 'a', 'b', relation);
    expect(explain(map, relation)).toMatch(/^Ben is already linked to Ada/);
  });

  it('explains a second sibling link', () => {
    const map = addRelation(people, 'a', 'b', sibling);
    expect(explain(map, sibling)).toBe('Ben and Ada are already siblings.');
  });

  it('links siblings directly who are joined through someone else', () => {
    const map = applySteps(
      people,
      current => addSiblingLink(current, { id: '1', personIds: ['a', 'c'] }),
      current => addSiblingLink(current, { id: '2', personIds: ['c', 'b'] })
    );
    expect(siblingsOf(addRelation(map, 'a', 'b', sibling), 'a')).toEqual([
      'b',
      'c',
    ]);
  });
});

describe('readDraft', () => {
  const read = (day: string, month: string, year: string) =>
    readDraft({ day, month, year });

  it('reads a birthday with and without a year, and an empty one', () => {
    expect(read('29', '2', '')).toEqual({
      ok: true,
      birthday: { day: 29, month: 2 },
    });
    expect(read(' 05', '5', '1988')).toEqual({
      ok: true,
      birthday: { day: 5, month: 5, year: 1988 },
    });
    expect(read('', '', '')).toEqual({ ok: true, birthday: undefined });
    expect(toDraft({ day: 29, month: 2 })).toEqual({
      day: '29',
      month: '2',
      year: '',
    });
  });

  it.each([
    ['5', '', '', /day and a month/],
    ['', '', '1988', /day and a month/],
    ['5', '5', '88', /four digits/],
    ['31', '2', '', /does not exist/],
    ['29', '2', '2023', /does not exist/],
    ['x', '2', '', /does not exist/],
  ])('explains %j %j %j', (day, month, year, problem) => {
    expect(read(day, month, year)).toEqual({
      ok: false,
      problem: expect.stringMatching(problem),
    });
  });
});

describe('describeRemoval', () => {
  it('lists the links, groups and photo that go with a person', () => {
    const map = FIXTURES.relativeColleague;
    const [links, groups] = describeRemoval(map, 'sister', nameAll(map));
    expect(links).toBe('the family links to Martin Hale');
    expect(groups).toMatch(/^the place in /);
    const lonely = buildMap();
    expect(describeRemoval(lonely, 'center', nameAll(lonely))).toEqual([]);
  });

  it('tells relatives with the same name apart', () => {
    const map = applySteps(
      buildMap(),
      current => addPerson(current, { id: 'a', name: 'Ada', job: 'Baker' }),
      current => addPerson(current, { id: 'b', name: 'Ada', job: 'Cook' }),
      current => addPerson(current, { id: 'c', name: 'Cleo' }),
      ...['a', 'b'].map(
        id => (current: MapDocument) =>
          addRelation(current, 'c', id, { kind: 'child', type: 'biological' })
      )
    );
    expect(describeRemoval(map, 'c', nameAll(map))).toEqual([
      'the family links to Ada (Baker) and Ada (Cook)',
    ]);
  });
});
