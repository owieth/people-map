import { createFamilyIndex, type MapDocument, type PersonId } from '@/model';
import type { PersonName } from './person-names';

const LIST = new Intl.ListFormat('en-GB');

/** What disappears together with a person, one sentence part per entry. */
export function describeRemoval(
  document: MapDocument,
  personId: PersonId,
  names: ReadonlyMap<PersonId, PersonName>
): readonly string[] {
  const family = createFamilyIndex(document);
  const relatives = [
    ...family.parentsOf(personId),
    ...family.childrenOf(personId),
    ...family.partnersOf(personId),
  ].map(({ person }) => person);
  const linkedIds = new Set(
    document.siblingLinks
      .filter(link => link.personIds.includes(personId))
      .flatMap(link => link.personIds)
  );
  const siblings = family
    .linkedSiblingsOf(personId)
    .filter(person => linkedIds.has(person.id));
  const linked = new Map(
    [...relatives, ...siblings].map(person => [
      person.id,
      names.get(person.id)?.distinct ?? person.name,
    ])
  );
  const groupIds = new Set(
    document.memberships
      .filter(entry => entry.personId === personId)
      .map(entry => entry.groupId)
  );
  const groups = document.groups.filter(group => groupIds.has(group.id));
  return [
    linked.size > 0 && `the family links to ${LIST.format(linked.values())}`,
    groups.length > 0 &&
      `the place in ${LIST.format(groups.map(group => group.name))}`,
    family.person(personId)?.photoId !== undefined && 'the photo',
  ].filter(part => part !== false);
}
