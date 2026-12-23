import { describe, expect, it } from 'vitest';
import {
  addGroup,
  addMembership,
  addParentLink,
  addPartnerLink,
  addPerson,
  addSiblingLink,
  compareByOrder,
  createMapDocument,
  LIMITS,
  type MapDocument,
  ModelError,
  type ModelErrorCode,
  removeGroup,
  removeMembership,
  removeParentLink,
  removePartnerLink,
  removePerson,
  removeSiblingLink,
  renameMap,
  reorderGroups,
  setPrimaryGroup,
  updateGroup,
  updatePageSettings,
  updateParentLink,
  updatePartnerLink,
  updatePerson,
  withRevision,
} from '.';
import { applySteps, buildMap } from './testing';

const person = (id: string) => (doc: MapDocument) =>
  addPerson(doc, { id, name: id });
const parent =
  (parentId: string, childId: string, id = `${parentId}-${childId}`) =>
  (doc: MapDocument) =>
    addParentLink(doc, { id, parentId, childId, type: 'biological' });
const partner =
  (a: string, b: string, id = `${a}_${b}`) =>
  (doc: MapDocument) =>
    addPartnerLink(doc, { id, personIds: [a, b], type: 'married' });
const sibling =
  (a: string, b: string, id = `${a}_${b}`) =>
  (doc: MapDocument) =>
    addSiblingLink(doc, { id, personIds: [a, b] });
const group = (id: string) => (doc: MapDocument) =>
  addGroup(doc, { id, name: id, type: 'friends' });
const member = (personId: string, groupId: string) => (doc: MapDocument) =>
  addMembership(doc, personId, groupId);

function expectError(
  run: () => unknown,
  code: ModelErrorCode,
  path?: (string | number)[]
) {
  let caught: unknown;
  try {
    run();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ModelError);
  expect(caught).toMatchObject(path ? { code, path } : { code });
}

function primaryGroupOf(doc: MapDocument, personId: string) {
  return doc.memberships
    .filter(entry => entry.personId === personId && entry.primary)
    .map(entry => entry.groupId);
}

describe('maps', () => {
  it('starts with only the person in the middle', () => {
    const doc = createMapDocument({
      id: 'm',
      title: 'Family',
      centerPerson: { id: 'p', name: 'Robin' },
    });
    expect(doc).toMatchObject({
      schemaVersion: 1,
      revision: 0,
      centerPersonId: 'p',
      people: [{ id: 'p', name: 'Robin', order: 0 }],
      page: { paper: 'a4', orientation: 'landscape' },
    });
  });

  it('changes the title and the page', () => {
    const doc = updatePageSettings(renameMap(buildMap(), 'New'), {
      paper: 'a3',
    });
    expect(doc.title).toBe('New');
    expect(doc.page).toMatchObject({ paper: 'a3', orientation: 'landscape' });
    expectError(() => renameMap(doc, '  '), 'invalid-value');
    expectError(
      () => updatePageSettings(doc, { visibleDetails: ['job', 'job'] }),
      'invalid-value',
      ['visibleDetails']
    );
  });
});

describe('revision', () => {
  it('changes only through withRevision', () => {
    const doc = withRevision(buildMap(), 5);
    expect(renameMap(doc, 'Other').revision).toBe(5);
    expectError(() => withRevision(doc, -1), 'invalid-value');
    expectError(
      () => withRevision(doc, Number.MAX_SAFE_INTEGER),
      'invalid-value'
    );
  });
});

describe('people', () => {
  it('treats text that shows nothing as empty', () => {
    const doc = buildMap(person('a'));
    const cleared = updatePerson(doc, 'a', {
      customLabel: '  ',
      job: '\u200b',
    });
    expect(cleared).toEqual(doc);
    expectError(
      () => updatePerson(doc, 'a', { name: '\u200b' }),
      'invalid-value'
    );
  });

  it('still adds people last when an imported order is at the limit', () => {
    const doc = buildMap(person('a'), person('b'));
    const atLimit = {
      ...doc,
      people: doc.people.map(entry =>
        entry.id === 'a' ? { ...entry, order: LIMITS.order } : entry
      ),
    };
    const added = applySteps(atLimit, person('c'), person('0-last'));
    expect(added.people.toSorted(compareByOrder).map(({ id }) => id)).toEqual([
      'center',
      'b',
      'a',
      'c',
      '0-last',
    ]);
  });

  it('needs only a name and keeps the order of adding', () => {
    const doc = buildMap(person('a'), person('b'));
    expect(doc.people.map(({ id, order }) => [id, order])).toEqual([
      ['center', 0],
      ['a', 1],
      ['b', 2],
    ]);
    expectError(() => addPerson(doc, { id: 'c', name: ' ' }), 'invalid-value', [
      'name',
    ]);
    expectError(
      () => addPerson(doc, { id: 'a', name: 'Again' }),
      'duplicate-id'
    );
  });

  it('sets and clears every optional field', () => {
    const details = {
      nickname: 'Al',
      photoId: 'photo',
      birthday: { month: 2, day: 29 },
      job: 'Baker',
      workplace: 'Bakery',
      location: 'Leeds',
      note: 'Line one\nLine two',
      customLabel: 'Neighbour',
      deceased: true,
      gender: 'female' as const,
    };
    const full = applySteps(buildMap(person('a')), doc =>
      updatePerson(doc, 'a', details)
    );
    expect(full.people[1]).toEqual({
      id: 'a',
      name: 'a',
      order: 1,
      ...details,
    });

    const cleared = updatePerson(full, 'a', {
      ...Object.fromEntries(Object.keys(details).map(key => [key, undefined])),
      job: '',
    });
    expect(Object.keys(cleared.people[1]!)).toEqual(['id', 'name', 'order']);
  });

  it('keeps spaces while typing and removes characters that break the SVG', () => {
    const doc = updatePerson(buildMap(person('a')), 'a', {
      name: 'Anna ',
      job: 'Baker\u0000\nand\tcook\ud800',
    });
    expect(doc.people[1]).toMatchObject({
      name: 'Anna ',
      job: 'Baker and cook\ufffd',
    });
  });

  it('rejects birthdays that are not real dates', () => {
    const doc = buildMap(person('a'));
    expectError(
      () =>
        updatePerson(doc, 'a', { birthday: { year: 2023, month: 2, day: 29 } }),
      'invalid-value',
      ['birthday']
    );
  });

  it('does not remove the person in the middle', () => {
    expectError(() => removePerson(buildMap(), 'center'), 'center-person');
  });

  it("removes a person's links and memberships, and nothing else", () => {
    const rest = buildMap(
      person('a'),
      person('b'),
      group('g'),
      parent('a', 'center'),
      member('a', 'g')
    );
    const doc = applySteps(
      rest,
      person('x'),
      parent('x', 'center'),
      parent('center', 'b'),
      partner('a', 'x'),
      sibling('x', 'b'),
      member('x', 'g'),
      current => removePerson(current, 'x')
    );
    expect(doc.people.map(({ id }) => id)).toEqual(['center', 'a', 'b']);
    expect(doc.parentLinks.map(({ id }) => id)).toEqual([
      'a-center',
      'center-b',
    ]);
    expect(doc.partnerLinks).toEqual([]);
    expect(doc.siblingLinks).toEqual([]);
    expect(doc.memberships).toEqual(rest.memberships);
  });

  it('reports unknown people', () => {
    expectError(() => removePerson(buildMap(), 'nobody'), 'not-found');
    expectError(() => updatePerson(buildMap(), 'nobody', {}), 'not-found');
  });

  it('stops at the size limit', () => {
    const doc = buildMap();
    const people = Array.from({ length: LIMITS.people }, (_, index) => ({
      id: `p${index}`,
      name: 'Same name',
      order: index,
    }));
    const full = { ...doc, centerPersonId: 'p0', people };
    expectError(
      () => addPerson(full, { id: 'extra', name: 'Extra' }),
      'limit-reached'
    );
  });
});

describe('links', () => {
  const doc = buildMap(person('a'), person('b'), person('c'));

  it('rejects links to oneself', () => {
    expectError(() => parent('a', 'a')(doc), 'self-link');
    expectError(() => partner('a', 'a')(doc), 'self-link');
    expectError(() => sibling('a', 'a')(doc), 'self-link');
  });

  it('rejects duplicate links, whatever their direction or type', () => {
    const linked = applySteps(
      doc,
      parent('a', 'b'),
      partner('a', 'c'),
      sibling('b', 'c')
    );
    expectError(
      () =>
        addParentLink(linked, {
          id: 'new',
          parentId: 'a',
          childId: 'b',
          type: 'step',
        }),
      'duplicate-link'
    );
    expectError(() => partner('c', 'a')(linked), 'duplicate-link');
    expectError(() => sibling('c', 'b')(linked), 'duplicate-link');
  });

  it('rejects ancestor cycles of any length and through any link type', () => {
    const line = applySteps(doc, parent('a', 'b'), current =>
      addParentLink(current, {
        id: 'step',
        parentId: 'b',
        childId: 'c',
        type: 'step',
      })
    );
    expectError(() => parent('b', 'a')(line), 'ancestor-cycle');
    expectError(() => parent('c', 'a')(line), 'ancestor-cycle');
  });

  it('allows an ancestor to be reached in two ways', () => {
    const diamond = applySteps(
      doc,
      parent('a', 'b'),
      parent('a', 'c'),
      parent('b', 'center'),
      parent('c', 'center')
    );
    expect(diamond.parentLinks).toHaveLength(4);
  });

  it('rejects links to unknown people', () => {
    expectError(() => parent('a', 'nobody')(doc), 'not-found');
    expectError(() => partner('nobody', 'a')(doc), 'not-found');
    expectError(() => sibling('a', 'nobody')(doc), 'not-found');
  });

  it('changes types and removes links', () => {
    const linked = applySteps(
      doc,
      parent('a', 'b'),
      partner('a', 'c'),
      sibling('b', 'c')
    );
    const changed = applySteps(
      linked,
      current => updateParentLink(current, 'a-b', 'adoptive'),
      current => updatePartnerLink(current, 'a_c', 'divorced')
    );
    expect(changed.parentLinks[0]?.type).toBe('adoptive');
    expect(changed.partnerLinks[0]?.type).toBe('divorced');
    const removed = applySteps(
      changed,
      current => removeParentLink(current, 'a-b'),
      current => removePartnerLink(current, 'a_c'),
      current => removeSiblingLink(current, 'b_c')
    );
    expect(removed).toEqual(doc);
    expectError(() => removeParentLink(removed, 'a-b'), 'not-found');
    expectError(
      () => updatePartnerLink(removed, 'a_c', 'married'),
      'not-found'
    );
    expectError(() => removeSiblingLink(removed, 'b_c'), 'not-found');
  });
});

describe('groups', () => {
  const doc = buildMap(
    person('a'),
    group('one'),
    group('two'),
    group('three'),
    member('a', 'two'),
    member('a', 'three'),
    member('a', 'one')
  );

  it('makes the first group primary and keeps exactly one primary', () => {
    expect(primaryGroupOf(doc, 'a')).toEqual(['two']);
    expect(primaryGroupOf(setPrimaryGroup(doc, 'a', 'one'), 'a')).toEqual([
      'one',
    ]);
  });

  it('promotes the first remaining group when the primary one goes', () => {
    expect(primaryGroupOf(removeMembership(doc, 'a', 'two'), 'a')).toEqual([
      'one',
    ]);
    expect(primaryGroupOf(removeGroup(doc, 'two'), 'a')).toEqual(['one']);
    const reordered = applySteps(doc, current =>
      reorderGroups(current, ['three', 'two', 'one'])
    );
    expect(primaryGroupOf(removeGroup(reordered, 'two'), 'a')).toEqual([
      'three',
    ]);
  });

  it('removes a group with its memberships and keeps the people', () => {
    const removed = removeGroup(doc, 'one');
    expect(removed.memberships.map(({ groupId }) => groupId)).toEqual([
      'two',
      'three',
    ]);
    expect(removed.people).toEqual(doc.people);
  });

  it('renames and reorders', () => {
    const changed = updateGroup(doc, 'one', { name: 'Chess', type: 'club' });
    expect(changed.groups[0]).toEqual({
      id: 'one',
      name: 'Chess',
      type: 'club',
      order: 0,
    });
    const reordered = reorderGroups(doc, ['three', 'one', 'two']);
    expect(reordered.groups.map(({ id, order }) => [id, order])).toEqual([
      ['one', 1],
      ['two', 2],
      ['three', 0],
    ]);
    expectError(() => reorderGroups(doc, ['one', 'two']), 'invalid-value');
    expectError(
      () => reorderGroups(doc, ['one', 'one', 'two']),
      'invalid-value'
    );
  });

  it('rejects a second membership in the same group and unknown ids', () => {
    expectError(() => member('a', 'one')(doc), 'duplicate-membership');
    expectError(() => member('a', 'nothing')(doc), 'not-found');
    expectError(() => member('nobody', 'one')(doc), 'not-found');
    expectError(() => setPrimaryGroup(doc, 'center', 'one'), 'not-found');
    expectError(() => removeMembership(doc, 'center', 'one'), 'not-found');
  });
});
