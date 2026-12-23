import { compareByOrder } from './order';
import type {
  MapDocument,
  ParentLink,
  PartnerLink,
  Person,
  PersonId,
} from './types';

export interface Relative<Link> {
  readonly person: Person;
  readonly link: Link;
}

export interface Sibling {
  readonly person: Person;
  /**
   * Parents both have, through links of any type. Empty when only sibling links
   * join them. If there are any, they decide between full, half and step.
   */
  readonly sharedParentIds: readonly PersonId[];
}

/** Fast lookups over the family links. Every list is sorted by person order, then id. */
export interface FamilyIndex {
  person(id: PersonId): Person | undefined;
  parentsOf(id: PersonId): readonly Relative<ParentLink>[];
  childrenOf(id: PersonId): readonly Relative<ParentLink>[];
  /** Current and former partners; the link type tells them apart. */
  partnersOf(id: PersonId): readonly Relative<PartnerLink>[];
  /**
   * Siblings by a shared parent or a chain of sibling links. Labels and layout
   * both use this together with `stepSiblingsOf`.
   */
  siblingsOf(id: PersonId): readonly Sibling[];
  /**
   * People with a step link, and current or widowed partners of a parent. Not
   * separated or divorced partners, and nobody who is a parent in another way.
   * A partner who died while the parent went on to be with another parent of this
   * person came before that parent, so needs a step link to count.
   */
  stepParentsOf(id: PersonId): readonly Person[];
  /** Children of step-parents who are not already in `siblingsOf`. */
  stepSiblingsOf(id: PersonId): readonly Person[];
  /**
   * Only those joined by a chain of sibling links, whether or not they share a
   * parent. "+ Mother" and "+ Father" link the new parent to all of them.
   */
  linkedSiblingsOf(id: PersonId): readonly Person[];
}

function bothWays({
  personIds: [a, b],
}: {
  readonly personIds: readonly [PersonId, PersonId];
}): readonly (readonly [PersonId, PersonId])[] {
  return [
    [a, b],
    [b, a],
  ];
}

function isFormer({ type }: PartnerLink): boolean {
  return type === 'separated' || type === 'divorced';
}

export function createFamilyIndex(document: MapDocument): FamilyIndex {
  const people = new Map(document.people.map(person => [person.id, person]));

  function collect<Link>(
    links: readonly Link[],
    ends: (link: Link) => readonly (readonly [from: PersonId, to: PersonId])[]
  ) {
    const relatives = new Map<PersonId, Relative<Link>[]>();
    for (const link of links) {
      for (const [from, to] of ends(link)) {
        const person = people.get(to);
        if (!person) continue;
        const list = relatives.get(from);
        if (list) list.push({ person, link });
        else relatives.set(from, [{ person, link }]);
      }
    }
    for (const list of relatives.values()) {
      list.sort((a, b) => compareByOrder(a.person, b.person));
    }
    return (id: PersonId): readonly Relative<Link>[] => relatives.get(id) ?? [];
  }

  const parentsOf = collect(document.parentLinks, link => [
    [link.childId, link.parentId],
  ]);
  const childrenOf = collect(document.parentLinks, link => [
    [link.parentId, link.childId],
  ]);
  const partnersOf = collect(document.partnerLinks, bothWays);
  const siblingLinksOf = collect(document.siblingLinks, bothWays);

  function linkedSiblingsOf(id: PersonId): readonly Person[] {
    const found = new Map<PersonId, Person>();
    const queue = [id];
    for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
      for (const { person } of siblingLinksOf(next)) {
        if (person.id === id || found.has(person.id)) continue;
        found.set(person.id, person);
        queue.push(person.id);
      }
    }
    return [...found.values()].sort(compareByOrder);
  }

  function siblingsOf(id: PersonId): readonly Sibling[] {
    const sharedParents = new Map<PersonId, PersonId[]>(
      linkedSiblingsOf(id).map(person => [person.id, []])
    );
    for (const { person: parent } of parentsOf(id)) {
      for (const { person: child } of childrenOf(parent.id)) {
        if (child.id === id) continue;
        const shared = sharedParents.get(child.id);
        if (shared) shared.push(parent.id);
        else sharedParents.set(child.id, [parent.id]);
      }
    }
    return [...sharedParents]
      .flatMap(([siblingId, sharedParentIds]) => {
        const person = people.get(siblingId);
        return person ? [{ person, sharedParentIds }] : [];
      })
      .sort((a, b) => compareByOrder(a.person, b.person));
  }

  function stepParentsOf(id: PersonId): readonly Person[] {
    const parents = parentsOf(id).filter(({ link }) => link.type !== 'step');
    const parentIds = new Set(parents.map(({ person }) => person.id));
    const candidates = [
      ...parentsOf(id).filter(({ link }) => link.type === 'step'),
      ...parents.flatMap(({ person: parent }) => {
        const partners = partnersOf(parent.id).filter(
          ({ link }) => !isFormer(link)
        );
        const isWithOtherParent = partners.some(({ person }) =>
          parentIds.has(person.id)
        );
        return partners.filter(({ person, link }) => {
          const outlivedParent = parent.deceased && !person.deceased;
          return (
            link.type !== 'widowed' || !isWithOtherParent || outlivedParent
          );
        });
      }),
    ];
    const found = new Map(candidates.map(({ person }) => [person.id, person]));
    return [...found.values()]
      .filter(person => person.id !== id && !parentIds.has(person.id))
      .sort(compareByOrder);
  }

  function stepSiblingsOf(id: PersonId): readonly Person[] {
    const known = new Set(siblingsOf(id).map(({ person }) => person.id));
    const found = new Map(
      stepParentsOf(id)
        .flatMap(stepParent => childrenOf(stepParent.id))
        .filter(({ link }) => link.type !== 'step')
        .map(({ person }) => [person.id, person])
    );
    return [...found.values()]
      .filter(person => person.id !== id && !known.has(person.id))
      .sort(compareByOrder);
  }

  return {
    person: id => people.get(id),
    parentsOf,
    childrenOf,
    partnersOf,
    siblingsOf,
    stepParentsOf,
    stepSiblingsOf,
    linkedSiblingsOf,
  };
}
