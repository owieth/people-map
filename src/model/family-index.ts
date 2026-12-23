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

/** Fast lookups over the family links. Every list is sorted by person order, then id. */
export interface FamilyIndex {
  person(id: PersonId): Person | undefined;
  parentsOf(id: PersonId): readonly Relative<ParentLink>[];
  childrenOf(id: PersonId): readonly Relative<ParentLink>[];
  /** Current and former partners; the link type tells them apart. */
  partnersOf(id: PersonId): readonly Relative<PartnerLink>[];
  /** Everyone joined by sibling links, directly or through others. Does not look at parents. */
  linkedSiblingsOf(id: PersonId): readonly Person[];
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

  const siblingsOf = collect(document.siblingLinks, ({ personIds: [a, b] }) => [
    [a, b],
    [b, a],
  ]);

  return {
    person: id => people.get(id),
    parentsOf: collect(document.parentLinks, link => [
      [link.childId, link.parentId],
    ]),
    childrenOf: collect(document.parentLinks, link => [
      [link.parentId, link.childId],
    ]),
    partnersOf: collect(document.partnerLinks, ({ personIds: [a, b] }) => [
      [a, b],
      [b, a],
    ]),
    linkedSiblingsOf(id) {
      const found = new Map<PersonId, Person>();
      const queue = [id];
      for (
        let current = queue.pop();
        current !== undefined;
        current = queue.pop()
      ) {
        for (const { person } of siblingsOf(current)) {
          if (person.id === id || found.has(person.id)) continue;
          found.set(person.id, person);
          queue.push(person.id);
        }
      }
      return [...found.values()].sort(compareByOrder);
    },
  };
}
