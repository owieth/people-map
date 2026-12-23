import {
  compareByOrder,
  type FamilyIndex,
  type MapDocument,
  type ParentLink,
  type PartnerLink,
  type Person,
  type PersonId,
  type Relative,
} from '@/model';

/** The rows of the tree, from top to bottom. */
export const ROW = { grandparents: 0, parents: 1, center: 2, children: 3 };

export interface TreePerson {
  readonly person: Person;
  /** Neighbours from different branches get more space between them. */
  readonly branch: string;
}

export interface FamilyTree {
  /** Four rows, each from left to right. Any but the centre row can be empty. */
  readonly rows: readonly (readonly TreePerson[])[];
  /** Relatives without a place in the tree. */
  readonly moreFamily: readonly Person[];
}

function isFormer({ type }: PartnerLink): boolean {
  return type === 'separated' || type === 'divorced';
}

/** Current partners first. */
function sortPartners(
  partners: readonly Relative<PartnerLink>[]
): readonly Person[] {
  return partners
    .toSorted(
      (a, b) =>
        Number(isFormer(a.link)) - Number(isFormer(b.link)) ||
        compareByOrder(a.person, b.person)
    )
    .map(({ person }) => person);
}

/** Birth parents first, so they stand in the middle. */
function sortParents(
  parents: readonly Relative<ParentLink>[]
): readonly Person[] {
  return parents
    .toSorted(
      (a, b) =>
        Number(a.link.type === 'adoptive') -
          Number(b.link.type === 'adoptive') ||
        compareByOrder(a.person, b.person)
    )
    .map(({ person }) => person);
}

/** Father left, mother right; otherwise by order. */
function sortCouple([a, b]: readonly [Person, Person]): readonly [
  Person,
  Person,
] {
  const isSwapped =
    (b.gender === 'male' && a.gender !== 'male') ||
    (a.gender === 'female' && b.gender !== 'female');
  return isSwapped ? [b, a] : [a, b];
}

/** Everyone joined to the centre person by any chain of family links. */
function findRelatives(document: MapDocument): ReadonlySet<PersonId> {
  const neighbours = new Map<PersonId, PersonId[]>();
  const join = (a: PersonId, b: PersonId) => {
    neighbours.set(a, [...(neighbours.get(a) ?? []), b]);
    neighbours.set(b, [...(neighbours.get(b) ?? []), a]);
  };
  document.parentLinks.forEach(link => join(link.parentId, link.childId));
  document.partnerLinks.forEach(({ personIds }) => join(...personIds));
  document.siblingLinks.forEach(({ personIds }) => join(...personIds));
  const found = new Set([document.centerPersonId]);
  for (const id of found) {
    for (const neighbour of neighbours.get(id) ?? []) found.add(neighbour);
  }
  return found;
}

export function createFamilyTree(
  document: MapDocument,
  family: FamilyIndex
): FamilyTree {
  const centerPerson = family.person(document.centerPersonId);
  if (!centerPerson) throw new Error('The person in the middle is missing.');
  const center = centerPerson;

  const placed = new Set<PersonId>([center.id]);
  /** Someone with two roles keeps the first one. */
  function claim(people: readonly Person[]): readonly Person[] {
    return people.filter(person => {
      if (placed.has(person.id)) return false;
      placed.add(person.id);
      return true;
    });
  }

  function claimParentsOf(child: Person): readonly Person[] {
    const parents = claim(
      sortParents(
        family.parentsOf(child.id).filter(({ link }) => link.type !== 'step')
      )
    );
    const stepParents = new Set(claim(family.stepParentsOf(child.id)));
    const takePartnersOf = (person: Person | undefined) => {
      const partners = person
        ? sortPartners(family.partnersOf(person.id)).filter(partner =>
            stepParents.has(partner)
          )
        : [];
      partners.forEach(partner => stepParents.delete(partner));
      return partners;
    };
    const [first, second, ...others] = parents;
    if (!first || !second) {
      const partners = takePartnersOf(first);
      return [...parents, ...partners, ...stepParents];
    }
    const [father, mother] = sortCouple([first, second]);
    const leftSide = takePartnersOf(father).toReversed();
    const rightSide = takePartnersOf(mother);
    const more = others.flatMap(parent => [parent, ...takePartnersOf(parent)]);
    return [...leftSide, father, mother, ...rightSide, ...more, ...stepParents];
  }

  function claimSiblingsOf(person: Person): readonly Person[] {
    return claim([
      ...family.siblingsOf(person.id).map(sibling => sibling.person),
      ...family.stepSiblingsOf(person.id),
    ]);
  }

  /** The middle of a person's parents in the row above, to keep lines short. */
  function parentPosition(
    person: Person,
    parents: readonly Person[],
    fallback: number
  ): number {
    const positions = family
      .parentsOf(person.id)
      .map(({ person: parent }) => parents.indexOf(parent))
      .filter(position => position >= 0);
    if (positions.length === 0) return fallback;
    return positions.reduce((sum, value) => sum + value, 0) / positions.length;
  }

  function sortByParents(
    people: readonly Person[],
    parents: readonly Person[],
    fallback: number
  ): readonly Person[] {
    const position = new Map(
      people.map(person => [person, parentPosition(person, parents, fallback)])
    );
    return people.toSorted(
      (a, b) =>
        (position.get(a) ?? 0) - (position.get(b) ?? 0) || compareByOrder(a, b)
    );
  }

  function claimGrandparents(parent: Person): readonly TreePerson[] {
    const [first, second, ...others] = claim(
      sortParents(
        family.parentsOf(parent.id).filter(({ link }) => link.type !== 'step')
      )
    );
    if (!first) return [];
    const couple = second ? sortCouple([first, second]) : [first];
    return [...couple, ...others].map(person => ({
      person,
      branch: parent.id,
    }));
  }

  const parents = claimParentsOf(center);
  const partnerLinks = family.partnersOf(center.id);
  const partners = claim(sortPartners(partnerLinks));
  const siblings = claimSiblingsOf(center);
  const stepParentIds = new Set(
    family.stepParentsOf(center.id).map(({ id }) => id)
  );
  const grandparents = parents
    .filter(parent => !stepParentIds.has(parent.id))
    .flatMap(claimGrandparents);
  const currentPartnerIds = new Set(
    partnerLinks
      .filter(({ link }) => !isFormer(link))
      .map(({ person }) => person.id)
  );
  const children = claim(
    [center.id, ...currentPartnerIds].flatMap(id =>
      family.childrenOf(id).map(({ person }) => person)
    )
  );
  const mainPartner = partners.find(({ id }) => currentPartnerIds.has(id));
  const inLaws = mainPartner ? claimParentsOf(mainPartner) : [];
  const partnerSiblings = mainPartner ? claimSiblingsOf(mainPartner) : [];

  // The main partner stands on the right, the next one on the left, and so on.
  const rightPartners = partners.filter((_, index) => index % 2 === 0);
  const leftPartners = partners.filter((_, index) => index % 2 === 1);
  const centerPosition = parentPosition(
    center,
    parents,
    (parents.length - 1) / 2
  );
  const sortedSiblings = sortByParents(siblings, parents, centerPosition);
  const hasInLaws = inLaws.length + partnerSiblings.length > 0;
  const siblingsOnLeft = hasInLaws
    ? siblings.length
    : Math.ceil(
        (siblings.length + rightPartners.length - leftPartners.length) / 2
      );
  const centerRow = [
    ...sortedSiblings.slice(0, siblingsOnLeft),
    ...leftPartners.toReversed(),
    center,
    ...rightPartners,
    ...sortedSiblings.slice(siblingsOnLeft),
    ...sortByParents(partnerSiblings, inLaws, 0),
  ];
  const branchOf =
    (branch: string) =>
    (person: Person): TreePerson => ({ person, branch });
  const rows: FamilyTree['rows'] = [
    grandparents,
    [...parents.map(branchOf('own')), ...inLaws.map(branchOf('partner'))],
    centerRow.map(branchOf('own')),
    sortByParents(children, centerRow, centerRow.indexOf(center)).map(
      branchOf('own')
    ),
  ];

  const relatives = findRelatives(document);
  const moreFamily = document.people
    .filter(person => relatives.has(person.id) && !placed.has(person.id))
    .sort(compareByOrder);
  return { rows, moreFamily };
}
