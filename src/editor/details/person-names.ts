import {
  type Birthday,
  compareByOrder,
  createFamilyIndex,
  type MapDocument,
  type Person,
  type PersonId,
} from '@/model';
import type { RelationshipLabels } from '@/relationships';

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export interface PersonName {
  readonly id: PersonId;
  readonly name: string;
  /** What tells this person apart, such as "Father" or "Friend · Choir". */
  readonly hint: string;
  /** Both in one line. */
  readonly full: string;
  /** The name alone, or `full` when others share it. For use in sentences. */
  readonly distinct: string;
}

function formatBirthday({ day, month, year }: Birthday): string {
  return `born ${day} ${MONTHS[month - 1]}${year === undefined ? '' : ` ${year}`}`;
}

const isText = (text: string | undefined): text is string =>
  text !== undefined && text !== '';

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return [...groups.values()];
}

/** Uses one detail per person, and more only where people share a name. */
export function namePeople(
  document: MapDocument,
  labels: RelationshipLabels
): ReadonlyMap<PersonId, PersonName> {
  const family = createFamilyIndex(document);
  const groupNames = new Map(
    document.groups.map(group => [group.id, group.name])
  );

  function detailsOf(person: Person): readonly string[] {
    const parents = family.parentsOf(person.id).map(entry => entry.person.name);
    const children = family
      .childrenOf(person.id)
      .map(entry => entry.person.name);
    return [
      person.id === document.centerPersonId ? 'In the middle' : undefined,
      labels.get(person.id),
      ...document.memberships
        .filter(entry => entry.personId === person.id)
        .sort((a, b) => Number(b.primary) - Number(a.primary))
        .map(entry => groupNames.get(entry.groupId)),
      person.job,
      person.workplace,
      person.location,
      person.nickname,
      person.birthday && formatBirthday(person.birthday),
      parents.length > 0 ? `child of ${parents.join(' and ')}` : undefined,
      children.length > 0 ? `parent of ${children.join(' and ')}` : undefined,
    ].filter(isText);
  }

  const sorted = [...document.people].sort(compareByOrder);
  const names = new Map<PersonId, PersonName>();

  function setName(person: Person, hint: string, isShared: boolean): void {
    const full = hint ? `${person.name} (${hint})` : person.name;
    const { id, name } = person;
    names.set(id, { id, name, hint, full, distinct: isShared ? full : name });
  }

  function tellApart(
    namesakes: readonly Person[],
    detailCount: number,
    isShared: boolean
  ): void {
    const hintOf = (person: Person) =>
      detailsOf(person).slice(0, detailCount).join(' · ');
    const hasMore = namesakes.some(
      person => detailsOf(person).length > detailCount
    );
    for (const lookalikes of groupBy(namesakes, hintOf)) {
      if (lookalikes.length === 1 || !hasMore) {
        lookalikes.forEach((person, index) => {
          const number =
            lookalikes.length > 1 ? `number ${index + 1}` : undefined;
          setName(
            person,
            [hintOf(person), number].filter(isText).join(' · '),
            isShared
          );
        });
      } else tellApart(lookalikes, detailCount + 1, isShared);
    }
  }

  for (const namesakes of groupBy(sorted, person =>
    person.name.trim().toLowerCase()
  )) {
    tellApart(namesakes, 1, namesakes.length > 1);
  }
  return names;
}
