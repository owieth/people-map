import { describe, expect, it } from 'vitest';
import {
  addParentLink,
  addPartnerLink,
  addPerson,
  addSiblingLink,
  createFamilyIndex,
  type MapDocument,
  type PartnerLinkType,
  updatePerson,
} from '.';
import { applySteps, buildMap } from './testing';

const person = (id: string) => (doc: MapDocument) =>
  addPerson(doc, { id, name: id });

const family = buildMap(
  person('z'),
  person('b'),
  person('a'),
  person('sister'),
  person('brother'),
  doc =>
    addParentLink(doc, {
      id: 'l1',
      parentId: 'a',
      childId: 'center',
      type: 'step',
    }),
  doc =>
    addParentLink(doc, {
      id: 'l2',
      parentId: 'z',
      childId: 'center',
      type: 'biological',
    }),
  doc =>
    addPartnerLink(doc, { id: 'l3', personIds: ['a', 'z'], type: 'married' }),
  doc =>
    addPartnerLink(doc, { id: 'l4', personIds: ['b', 'z'], type: 'divorced' }),
  doc => addSiblingLink(doc, { id: 'l5', personIds: ['brother', 'sister'] }),
  doc => addSiblingLink(doc, { id: 'l6', personIds: ['center', 'brother'] })
);

function describeIndex(document: MapDocument) {
  const index = createFamilyIndex(document);
  const pairs = (
    list: readonly { person: { id: string }; link: { type: string } }[]
  ) => list.map(({ person, link }) => `${person.id}:${link.type}`);
  return {
    parents: pairs(index.parentsOf('center')),
    children: pairs(index.childrenOf('z')),
    partners: pairs(index.partnersOf('z')),
    siblings: index.linkedSiblingsOf('center').map(({ id }) => id),
    allSiblings: index
      .siblingsOf('center')
      .map(({ person, sharedParentIds }) => [person.id, sharedParentIds]),
    nobody: [index.person('nobody'), index.parentsOf('nobody')],
  };
}

it('finds relatives in both directions, sorted by person order', () => {
  expect(describeIndex(family)).toEqual({
    parents: ['z:biological', 'a:step'],
    children: ['center:biological'],
    partners: ['b:divorced', 'a:married'],
    siblings: ['sister', 'brother'],
    allSiblings: [
      ['sister', []],
      ['brother', []],
    ],
    nobody: [undefined, []],
  });
});

it('does not depend on the order of the stored lists', () => {
  const reversed = {
    ...family,
    people: family.people.toReversed(),
    parentLinks: family.parentLinks.toReversed(),
    partnerLinks: family.partnerLinks.toReversed(),
    siblingLinks: family.siblingLinks.toReversed(),
  };
  expect(describeIndex(reversed)).toEqual(describeIndex(family));
});

it('knows siblings by shared parents and by sibling links', () => {
  const shared = applySteps(
    family,
    person('half'),
    person('linked-to-half'),
    doc =>
      addParentLink(doc, {
        id: 'l7',
        parentId: 'z',
        childId: 'half',
        type: 'biological',
      }),
    doc =>
      addParentLink(doc, {
        id: 'l8',
        parentId: 'z',
        childId: 'brother',
        type: 'biological',
      }),
    doc =>
      addParentLink(doc, {
        id: 'l9',
        parentId: 'a',
        childId: 'brother',
        type: 'unknown',
      }),
    doc =>
      addSiblingLink(doc, { id: 'l10', personIds: ['half', 'linked-to-half'] })
  );
  const index = createFamilyIndex(shared);
  const siblings = index
    .siblingsOf('center')
    .map(({ person, sharedParentIds }) => [person.id, sharedParentIds]);
  expect(siblings).toEqual([
    ['sister', []],
    ['brother', ['z', 'a']],
    ['half', ['z']],
  ]);
  expect(index.linkedSiblingsOf('center').map(({ id }) => id)).toEqual([
    'sister',
    'brother',
  ]);
});

describe('step family', () => {
  const parentLink =
    (parentId: string, childId: string) => (doc: MapDocument) =>
      addParentLink(doc, {
        id: `${parentId}-${childId}`,
        parentId,
        childId,
        type: 'biological',
      });
  const withPartner = (type: PartnerLinkType) =>
    createFamilyIndex(
      buildMap(
        person('dad'),
        person('mum'),
        person('eva'),
        person('kim'),
        person('half'),
        parentLink('dad', 'center'),
        parentLink('mum', 'center'),
        parentLink('eva', 'kim'),
        parentLink('eva', 'half'),
        parentLink('dad', 'half'),
        doc =>
          addPartnerLink(doc, {
            id: 'p1',
            personIds: ['dad', 'mum'],
            type: 'divorced',
          }),
        doc =>
          addPartnerLink(doc, { id: 'p2', personIds: ['eva', 'dad'], type })
      )
    );
  const ids = (people: readonly { id: string }[]) => people.map(({ id }) => id);

  it.each(['partner', 'married', 'widowed'] as const)(
    "includes a parent's %s partner and their children, in both directions",
    type => {
      const index = withPartner(type);
      expect(ids(index.stepParentsOf('center'))).toEqual(['eva']);
      expect(ids(index.stepSiblingsOf('center'))).toEqual(['kim']);
      expect(ids(index.stepParentsOf('kim'))).toEqual(['dad']);
      expect(ids(index.stepSiblingsOf('kim'))).toEqual(['center']);
      expect(ids(index.stepParentsOf('half'))).toEqual([]);
    }
  );

  it.each(['separated', 'divorced'] as const)(
    'leaves out a %s partner',
    type => {
      const index = withPartner(type);
      expect(index.stepParentsOf('center')).toEqual([]);
      expect(index.stepSiblingsOf('center')).toEqual([]);
    }
  );

  it.each([
    { died: 'ada', link: 'married', expected: [] },
    { died: 'ada', link: 'widowed', expected: [] },
    { died: 'ada', link: 'divorced', expected: ['ada'] },
    { died: 'dad', link: 'widowed', expected: ['ada'] },
  ] as const)(
    'with parents $link, a widowed partner counts as $expected when $died died',
    ({ died, link, expected }) => {
      const index = createFamilyIndex(
        buildMap(
          person('dad'),
          person('mum'),
          person('ada'),
          doc => updatePerson(doc, died, { deceased: true }),
          parentLink('dad', 'center'),
          parentLink('mum', 'center'),
          doc =>
            addPartnerLink(doc, {
              id: 'p1',
              personIds: ['dad', 'mum'],
              type: link,
            }),
          doc =>
            addPartnerLink(doc, {
              id: 'p2',
              personIds: ['dad', 'ada'],
              type: 'widowed',
            })
        )
      );
      expect(ids(index.stepParentsOf('center'))).toEqual(expected);
    }
  );

  it('includes a step link without a partner link', () => {
    expect(ids(createFamilyIndex(family).stepParentsOf('center'))).toEqual([
      'a',
    ]);
  });
});
