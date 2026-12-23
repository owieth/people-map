import {
  createFamilyIndex,
  type Gender,
  type MapDocument,
  type PartnerLinkType,
  type Person,
  type PersonId,
  type Sibling,
} from '@/model';
import type { RelationshipLabels } from './types';

type Words = Readonly<Record<Gender, string>>;

function words(female: string, male: string, unspecified: string): Words {
  return { female, male, unspecified };
}

const same = (word: string): Words => words(word, word, word);

const PARENT = words('Mother', 'Father', 'Parent');
const ADOPTIVE_PARENT = words(
  'Adoptive mother',
  'Adoptive father',
  'Adoptive parent'
);
const STEP_PARENT = words('Stepmother', 'Stepfather', 'Step-parent');
const CHILD = words('Daughter', 'Son', 'Child');
const STEP_CHILD = words('Stepdaughter', 'Stepson', 'Stepchild');
const SIBLING = words('Sister', 'Brother', 'Sibling');
const HALF_SIBLING = words('Half-sister', 'Half-brother', 'Half-sibling');
const STEP_SIBLING = words('Stepsister', 'Stepbrother', 'Step-sibling');
const GRANDPARENT = words('Grandmother', 'Grandfather', 'Grandparent');
const GRANDCHILD = words('Granddaughter', 'Grandson', 'Grandchild');
const AUNT_OR_UNCLE = words('Aunt', 'Uncle', 'Aunt or uncle');
const COUSIN = same('Cousin');
const NIECE_OR_NEPHEW = words('Niece', 'Nephew', 'Niece or nephew');
const PARENT_IN_LAW = words('Mother-in-law', 'Father-in-law', 'Parent-in-law');
const SIBLING_IN_LAW = words(
  'Sister-in-law',
  'Brother-in-law',
  'Sibling-in-law'
);
const CHILD_IN_LAW = words('Daughter-in-law', 'Son-in-law', 'Child-in-law');
const SPOUSE = words('Wife', 'Husband', 'Spouse');

const PARTNER: Readonly<Record<PartnerLinkType, Words>> = {
  partner: same('Partner'),
  married: SPOUSE,
  widowed: SPOUSE,
  separated: same('Former partner'),
  divorced: words('Former wife', 'Former husband', 'Former spouse'),
};

const wordFor = (person: Person, choice: Words): string =>
  choice[person.gender ?? 'unspecified'];

const lowerFirst = (text: string): string =>
  text.charAt(0).toLowerCase() + text.slice(1);

/** Family questions with one answer each. "Parents" and "children" exclude step links. */
function createKinship(document: MapDocument) {
  const family = createFamilyIndex(document);

  const parentLinksOf = (id: PersonId) =>
    family.parentsOf(id).filter(({ link }) => link.type !== 'step');

  const childrenOf = (id: PersonId) =>
    family
      .childrenOf(id)
      .filter(({ link }) => link.type !== 'step')
      .map(({ person }) => person);

  function siblingWords(
    id: PersonId,
    { person, sharedParentIds }: Sibling
  ): Words {
    const mine = parentLinksOf(id);
    const theirs = parentLinksOf(person.id);
    const isIn = (links: typeof mine, parentId: PersonId) =>
      links.some(parent => parent.person.id === parentId);
    const shared = sharedParentIds.filter(
      parentId => isIn(mine, parentId) && isIn(theirs, parentId)
    );
    const birthParents = [mine, theirs].map(links =>
      links.filter(({ link }) => link.type !== 'adoptive')
    );
    // A step-parent of mine is no parent of mine, so a child by birth has a parent
    // I do not have, even when that parent of mine is unknown.
    const stepParentIds = new Set(
      family.stepParentsOf(id).map(step => step.id)
    );
    const isByStepParent = birthParents[1].some(parent =>
      stepParentIds.has(parent.person.id)
    );
    if (shared.length === 0) {
      const isLinked = family
        .linkedSiblingsOf(id)
        .some(linked => linked.id === person.id);
      if (!isLinked) return STEP_SIBLING;
      return isByStepParent ? HALF_SIBLING : SIBLING;
    }
    // One shared parent proves nothing while the other parent of either is unknown.
    // If they share a parent by birth, an adoptive parent leaves the other unknown.
    const isSharedByBirth = birthParents.every(links => isIn(links, shared[0]));
    const isHalf =
      shared.length === 1 &&
      (isByStepParent ||
        (isSharedByBirth ? birthParents : [mine, theirs]).every(
          links => links.length > 1
        ));
    return isHalf ? HALF_SIBLING : SIBLING;
  }

  const siblingsOf = (id: PersonId) =>
    family.siblingsOf(id).map(sibling => ({
      person: sibling.person,
      words: siblingWords(id, sibling),
    }));

  return {
    parentLinksOf,
    parentsOf: (id: PersonId) => parentLinksOf(id).map(({ person }) => person),
    childrenOf,
    siblingsOf,
    /** Full and half-siblings. */
    closeSiblingsOf: (id: PersonId) =>
      siblingsOf(id)
        .filter(sibling => sibling.words !== STEP_SIBLING)
        .map(({ person }) => person),
    stepParentsOf: family.stepParentsOf,
    stepSiblingsOf: family.stepSiblingsOf,
    stepChildrenOf: (id: PersonId) =>
      [
        ...family.childrenOf(id),
        ...family
          .partnersOf(id)
          .flatMap(({ person }) => family.childrenOf(person.id)),
      ]
        .map(({ person }) => person)
        .filter(child =>
          family.stepParentsOf(child.id).some(parent => parent.id === id)
        ),
    partnerLinksOf: family.partnersOf,
    spousesOf: (id: PersonId) =>
      family
        .partnersOf(id)
        .filter(
          ({ link }) => link.type === 'married' || link.type === 'widowed'
        )
        .map(({ person }) => person),
    unmarriedPartnersOf: (id: PersonId) =>
      family
        .partnersOf(id)
        .filter(({ link }) => link.type === 'partner')
        .map(({ person }) => person),
  };
}

/** Says "maternal" or "paternal" only when exactly one parent fits the word. */
function grandparentLabel(
  grandparent: Person,
  through: readonly Person[],
  parents: readonly Person[]
): string {
  const word = wordFor(grandparent, GRANDPARENT);
  const [parent, ...others] = through;
  const gender = parent.gender ?? 'unspecified';
  if (others.length > 0 || gender === 'unspecified') return word;
  if (parents.filter(person => person.gender === gender).length > 1) {
    return `${word}, via ${parent.name}`;
  }
  const side = gender === 'female' ? 'Maternal' : 'Paternal';
  return `${side} ${lowerFirst(word)}`;
}

/**
 * Works out the relationship of everyone to the person in the middle. The first
 * label a person gets is kept, so closer relationships come first below.
 */
export function deriveRelationshipLabels(
  document: MapDocument
): RelationshipLabels {
  const kin = createKinship(document);
  const center = document.centerPersonId;
  const labels = new Map<PersonId, string>();

  function add(person: Person, label: string): void {
    if (person.id !== center && !labels.has(person.id)) {
      labels.set(person.id, label);
    }
  }
  const addAll = (people: readonly Person[], choice: Words): void =>
    people.forEach(person => add(person, wordFor(person, choice)));

  const parents = kin.parentsOf(center);
  const children = kin.childrenOf(center);
  const siblings = kin.closeSiblingsOf(center);
  const auntsAndUncles = parents.flatMap(({ id }) => kin.closeSiblingsOf(id));

  for (const { person, link } of kin.partnerLinksOf(center)) {
    add(person, wordFor(person, PARTNER[link.type]));
  }
  for (const { person, link } of kin.parentLinksOf(center)) {
    add(
      person,
      wordFor(person, link.type === 'adoptive' ? ADOPTIVE_PARENT : PARENT)
    );
  }
  addAll(children, CHILD);
  for (const sibling of kin.siblingsOf(center)) {
    if (sibling.words !== STEP_SIBLING) {
      add(sibling.person, wordFor(sibling.person, sibling.words));
    }
  }
  const grandparents = new Map<Person, Person[]>();
  for (const parent of parents) {
    for (const grandparent of kin.parentsOf(parent.id)) {
      const through = grandparents.get(grandparent) ?? [];
      grandparents.set(grandparent, [...through, parent]);
    }
  }
  for (const [grandparent, through] of grandparents) {
    add(grandparent, grandparentLabel(grandparent, through, parents));
  }
  addAll(
    children.flatMap(({ id }) => kin.childrenOf(id)),
    GRANDCHILD
  );

  addAll(kin.stepParentsOf(center), STEP_PARENT);
  addAll(kin.stepChildrenOf(center), STEP_CHILD);
  for (const sibling of kin.siblingsOf(center)) {
    add(sibling.person, wordFor(sibling.person, sibling.words));
  }
  addAll(kin.stepSiblingsOf(center), STEP_SIBLING);

  addAll(auntsAndUncles, AUNT_OR_UNCLE);
  addAll(
    siblings.flatMap(({ id }) => kin.childrenOf(id)),
    NIECE_OR_NEPHEW
  );
  addAll(
    auntsAndUncles.flatMap(({ id }) => kin.childrenOf(id)),
    COUSIN
  );

  for (const { id } of kin.spousesOf(center)) {
    addAll(kin.parentsOf(id), PARENT_IN_LAW);
    addAll(kin.closeSiblingsOf(id), SIBLING_IN_LAW);
  }
  for (const [relatives, choice] of [
    [children, CHILD_IN_LAW],
    [siblings, SIBLING_IN_LAW],
    [auntsAndUncles, AUNT_OR_UNCLE],
  ] as const) {
    addAll(
      relatives.flatMap(({ id }) => kin.spousesOf(id)),
      choice
    );
  }
  for (const { id } of kin.spousesOf(center)) {
    const spouseSiblings = kin.closeSiblingsOf(id);
    addAll(
      spouseSiblings.flatMap(sibling => kin.spousesOf(sibling.id)),
      SIBLING_IN_LAW
    );
    addAll(
      spouseSiblings.flatMap(sibling => kin.childrenOf(sibling.id)),
      NIECE_OR_NEPHEW
    );
  }

  // "In-law" and "aunt" by marriage need a marriage, so these name the partner.
  for (const { id } of kin.unmarriedPartnersOf(center)) {
    const addPartners = (people: readonly Person[], choice: Words): void =>
      people.forEach(person =>
        add(person, `Partner’s ${lowerFirst(wordFor(person, choice))}`)
      );
    const partnerSiblings = kin.closeSiblingsOf(id);
    addPartners(kin.parentsOf(id), PARENT);
    addPartners(partnerSiblings, SIBLING);
    addPartners(
      partnerSiblings.flatMap(sibling => kin.childrenOf(sibling.id)),
      NIECE_OR_NEPHEW
    );
  }
  for (const relative of [...children, ...siblings, ...auntsAndUncles]) {
    for (const partner of kin.unmarriedPartnersOf(relative.id)) {
      add(partner, `${labels.get(relative.id)}’s partner`);
    }
  }

  for (const { id, customLabel } of document.people) {
    if (customLabel) labels.set(id, customLabel);
  }
  return labels;
}
