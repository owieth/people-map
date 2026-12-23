import { describe, expect, it } from 'vitest';
import {
  addPartnerLink,
  addPerson,
  createMapDocument,
  type MapDocument,
  updatePerson,
} from '@/model';
import { deriveRelationshipLabels } from '@/relationships';
import {
  addMember,
  addNamedGroup,
  addRelative,
  findGroup,
  nextRelation,
  type Relation,
  relationsToAdd,
} from './add-person';

const start = createMapDocument({
  id: 'map',
  title: 'Map',
  centerPerson: { id: 'center', name: 'Robin' },
});

/** Adds people around the centre person; each id is the name. */
function build(...steps: readonly [Relation, string][]): MapDocument {
  return steps.reduce((map, [relation, name]) => {
    let count = 0;
    return addRelative(map, 'center', relation, name, () =>
      count++ === 0 ? name : `${name}-${count}`
    );
  }, start);
}

const parentsOf = (map: MapDocument, childId: string) =>
  map.parentLinks
    .filter(link => link.childId === childId)
    .map(link => link.parentId)
    .sort();

const labelsOf = (map: MapDocument) =>
  Object.fromEntries(deriveRelationshipLabels(map));

describe('addRelative', () => {
  it('adds a sibling without inventing parents', () => {
    const map = build(['sibling', 'Ana']);
    expect(map.people).toHaveLength(2);
    expect(map.siblingLinks).toHaveLength(1);
    expect(labelsOf(map)).toEqual({ Ana: 'Sibling' });
  });

  it('links a new sibling to everyone who is already linked', () => {
    const map = build(['sibling', 'Ana'], ['sibling', 'Ben']);
    expect(map.siblingLinks.map(link => [...link.personIds].sort())).toEqual([
      ['Ana', 'center'],
      ['Ben', 'center'],
      ['Ana', 'Ben'],
    ]);
  });

  it('gives a new sibling both known parents', () => {
    const map = build(
      ['mother', 'Mia'],
      ['father', 'Finn'],
      ['sibling', 'Ana']
    );
    expect(parentsOf(map, 'Ana')).toEqual(['Finn', 'Mia']);
    expect(map.siblingLinks).toEqual([]);
  });

  it('links a new parent to all linked siblings and sets the gender', () => {
    const map = build(
      ['sibling', 'Ana'],
      ['sibling', 'Ben'],
      ['mother', 'Mia']
    );
    for (const child of ['center', 'Ana', 'Ben'])
      expect(parentsOf(map, child)).toEqual(['Mia']);
    expect(labelsOf(map).Mia).toBe('Mother');
  });

  it('keeps full siblings when the second parent comes last', () => {
    const map = build(
      ['mother', 'Mia'],
      ['sibling', 'Ana'],
      ['father', 'Finn']
    );
    expect(parentsOf(map, 'Ana')).toEqual(['Finn', 'Mia']);
    expect(labelsOf(map).Ana).toBe('Sibling');
  });

  it('gives a child of one parent to the other known parent too', () => {
    const map = build(['mother', 'Mia'], ['father', 'Tom']);
    const added = addRelative(map, 'Mia', 'child', 'Ben', () =>
      crypto.randomUUID()
    );
    const ben = added.people.find(({ name }) => name === 'Ben');
    expect(parentsOf(added, ben?.id ?? '')).toEqual(['Mia', 'Tom']);
  });

  it('gives a child to the person and their only current partner', () => {
    const map = build(['partner', 'Sam'], ['child', 'Ivy']);
    expect(parentsOf(map, 'Ivy')).toEqual(['Sam', 'center']);
    expect(labelsOf(map)).toEqual({ Sam: 'Partner', Ivy: 'Child' });
  });

  it('does not guess the other parent after a separation', () => {
    const map = addPartnerLink(addPerson(start, { id: 'Ex', name: 'Ex' }), {
      id: 'link',
      personIds: ['center', 'Ex'],
      type: 'divorced',
    });
    const added = addRelative(map, 'center', 'child', 'Ivy', () =>
      crypto.randomUUID()
    );
    expect(added.parentLinks).toHaveLength(1);
  });

  it('refuses an empty name', () => {
    expect(() => build(['child', ' '])).toThrow();
  });
});

describe('what to add next', () => {
  it('offers a parent only while one is missing', () => {
    expect(relationsToAdd(start, 'center')).toEqual([
      'father',
      'mother',
      'sibling',
      'partner',
      'child',
    ]);
    const map = build(['mother', 'Mia']);
    expect(relationsToAdd(map, 'center')[0]).toBe('father');
    expect(relationsToAdd(map, 'center')).not.toContain('mother');
    const both = updatePerson(build(['mother', 'A'], ['father', 'B']), 'A', {
      gender: 'unspecified',
    });
    expect(relationsToAdd(both, 'center')[0]).toBe('sibling');
  });

  it('moves on to the most likely person', () => {
    const map = build(['mother', 'Mia']);
    expect(nextRelation(map, 'center', 'mother')).toBe('father');
    expect(
      nextRelation(build(['mother', 'A'], ['father', 'B']), 'center', 'father')
    ).toBe('sibling');
    expect(nextRelation(map, 'center', 'sibling')).toBe('sibling');
    expect(nextRelation(map, 'center', 'partner')).toBe('child');
  });
});

describe('groups', () => {
  it('adds people to a group as their primary group', () => {
    const map = addMember(
      addNamedGroup(start, 'group', 'Climbing'),
      'group',
      'Joan',
      () => 'Joan'
    );
    expect(map.memberships).toEqual([
      { personId: 'Joan', groupId: 'group', primary: true },
    ]);
  });

  it('finds a group whatever the case', () => {
    const map = addNamedGroup(start, 'group', 'Climbing');
    expect(findGroup(map, ' climbing ')?.id).toBe('group');
    expect(findGroup(map, 'Chess')).toBeUndefined();
  });
});
