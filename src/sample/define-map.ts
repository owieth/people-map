import {
  DEFAULT_PAGE_SETTINGS,
  type Group,
  type GroupId,
  type MapDocument,
  type PageSettings,
  type ParentLinkType,
  type PartnerLinkType,
  type Person,
  type PersonId,
  SCHEMA_VERSION,
} from '@/model';

interface MapDefinition {
  readonly id: string;
  readonly title: string;
  readonly page?: Partial<PageSettings>;
  /** The first person is in the middle. The order of the list is their `order`. */
  readonly people: readonly Omit<Person, 'order'>[];
  readonly parents?: readonly (readonly [
    parentId: PersonId,
    childId: PersonId,
    type?: ParentLinkType,
  ])[];
  readonly partners?: readonly (readonly [
    PersonId,
    PersonId,
    PartnerLinkType,
  ])[];
  readonly siblings?: readonly (readonly [PersonId, PersonId])[];
  readonly groups?: readonly (Omit<Group, 'order'> & {
    readonly members: readonly PersonId[];
  })[];
  /** The primary group of people in several groups. Otherwise it is their first. */
  readonly primaryGroups?: Readonly<Record<PersonId, GroupId>>;
}

/** Spells out a whole map from short lists. Link ids come from the people they join. */
export function defineMap({
  id,
  title,
  page,
  people,
  parents = [],
  partners = [],
  siblings = [],
  groups = [],
  primaryGroups = {},
}: MapDefinition): MapDocument {
  const primaryGroupOf = (personId: PersonId) =>
    primaryGroups[personId] ??
    groups.find(({ members }) => members.includes(personId))?.id;
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    title,
    centerPersonId: people[0].id,
    revision: 0,
    page: { ...DEFAULT_PAGE_SETTINGS, ...page },
    people: people.map((person, order) => ({ ...person, order })),
    parentLinks: parents.map(([parentId, childId, type = 'biological']) => ({
      id: `parent_${parentId}_${childId}`,
      parentId,
      childId,
      type,
    })),
    partnerLinks: partners.map(([a, b, type]) => ({
      id: `partner_${a}_${b}`,
      personIds: [a, b],
      type,
    })),
    siblingLinks: siblings.map(([a, b]) => ({
      id: `sibling_${a}_${b}`,
      personIds: [a, b],
    })),
    groups: groups.map(({ id, name, type }, order) => ({
      id,
      name,
      type,
      order,
    })),
    memberships: groups.flatMap(({ id: groupId, members }) =>
      members.map(personId => ({
        personId,
        groupId,
        primary: primaryGroupOf(personId) === groupId,
      }))
    ),
  };
}
