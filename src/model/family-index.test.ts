import { expect, it } from 'vitest';
import {
  addParentLink,
  addPartnerLink,
  addPerson,
  addSiblingLink,
  createFamilyIndex,
  type MapDocument,
} from '.';
import { buildMap } from './testing';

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
    nobody: [index.person('nobody'), index.parentsOf('nobody')],
  };
}

it('finds relatives in both directions, sorted by person order', () => {
  expect(describeIndex(family)).toEqual({
    parents: ['z:biological', 'a:step'],
    children: ['center:biological'],
    partners: ['b:divorced', 'a:married'],
    siblings: ['sister', 'brother'],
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
