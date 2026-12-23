import {
  compareByOrder,
  type MapDocument,
  type Person,
  type PersonId,
} from '@/model';
import type { ClusterContent } from './cluster';
import type { FamilyTree } from './family-tree';

/** Who stands together in a cluster. */
export interface ClusterMembers extends Omit<ClusterContent, 'cards'> {
  readonly people: readonly Person[];
}

export interface GroupPlan {
  readonly clusters: readonly ClusterMembers[];
  /** For each person, the groups their place on the map does not show. */
  readonly otherGroups: ReadonlyMap<PersonId, readonly string[]>;
}

/**
 * Relatives stay with the family, everyone else goes in their primary group, and
 * people without a group in "Others". Clusters without people are left out.
 */
export function planGroups(document: MapDocument, tree: FamilyTree): GroupPlan {
  const family = new Set([
    ...tree.rows.flat().map(({ person }) => person.id),
    ...tree.moreFamily.map(({ id }) => id),
  ]);
  const primaryGroup = new Map(
    document.memberships
      .filter(({ primary, personId }) => primary && !family.has(personId))
      .map(({ personId, groupId }) => [personId, groupId])
  );
  const groups = document.groups.toSorted(compareByOrder);
  const outsiders = document.people
    .filter(({ id }) => !family.has(id))
    .sort(compareByOrder);

  const clusters: ClusterMembers[] = [
    ...groups.map((group): ClusterMembers => ({
      id: `group:${group.id}`,
      kind: 'group',
      groupId: group.id,
      name: group.name,
      people: outsiders.filter(({ id }) => primaryGroup.get(id) === group.id),
    })),
    {
      id: 'more-family',
      kind: 'more-family',
      name: 'More family',
      people: tree.moreFamily,
    },
    {
      id: 'others',
      kind: 'others',
      name: 'Others',
      people: outsiders.filter(({ id }) => !primaryGroup.has(id)),
    },
  ];

  const membersOf = Map.groupBy(document.memberships, ({ groupId }) => groupId);
  const otherGroups = new Map<PersonId, string[]>();
  for (const { id, name } of groups) {
    for (const { personId } of membersOf.get(id) ?? []) {
      if (primaryGroup.get(personId) === id) continue;
      otherGroups.set(personId, [...(otherGroups.get(personId) ?? []), name]);
    }
  }
  return {
    clusters: clusters.filter(({ people }) => people.length > 0),
    otherGroups,
  };
}
