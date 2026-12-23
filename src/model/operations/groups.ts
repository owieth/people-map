import { ModelError } from '../errors';
import { compareByOrder, nextOrder } from '../order';
import { assertRules } from '../rules';
import { groupSchema } from '../schema';
import type { Group, GroupId, MapDocument, PersonId } from '../types';
import { assertExists, validate } from './validate';

export type NewGroup = Omit<Group, 'order'>;
export type GroupChanges = Partial<Omit<Group, 'id' | 'order'>>;

/** Gives everyone who lost their primary group a new one: the first by group order. */
export function withPrimaryGroups(document: MapDocument): MapDocument {
  const rank = new Map(
    [...document.groups]
      .sort(compareByOrder)
      .map((group, index) => [group.id, index])
  );
  const rankOf = (groupId: GroupId) => rank.get(groupId) ?? Infinity;
  const settled = new Set(
    document.memberships
      .filter(entry => entry.primary)
      .map(entry => entry.personId)
  );
  const promoted = new Map<PersonId, GroupId>();
  for (const { personId, groupId } of document.memberships) {
    if (settled.has(personId)) continue;
    const best = promoted.get(personId);
    if (best === undefined || rankOf(groupId) < rankOf(best))
      promoted.set(personId, groupId);
  }
  if (promoted.size === 0) return document;
  return {
    ...document,
    memberships: document.memberships.map(entry =>
      promoted.get(entry.personId) === entry.groupId
        ? { ...entry, primary: true }
        : entry
    ),
  };
}

export function addGroup(document: MapDocument, group: NewGroup): MapDocument {
  const added = validate(groupSchema, {
    ...group,
    order: nextOrder(document.groups),
  });
  return assertRules({ ...document, groups: [...document.groups, added] });
}

export function updateGroup(
  document: MapDocument,
  groupId: GroupId,
  changes: GroupChanges
): MapDocument {
  assertExists(document.groups, groupId, 'group');
  return {
    ...document,
    groups: document.groups.map(group =>
      group.id === groupId
        ? validate(groupSchema, {
            ...group,
            ...changes,
            id: group.id,
            order: group.order,
          })
        : group
    ),
  };
}

/** Takes every group id once, in the new order. */
export function reorderGroups(
  document: MapDocument,
  groupIds: readonly GroupId[]
): MapDocument {
  const position = new Map(groupIds.map((id, index) => [id, index]));
  const isComplete =
    groupIds.length === document.groups.length &&
    position.size === groupIds.length &&
    document.groups.every(group => position.has(group.id));
  if (!isComplete) {
    throw new ModelError(
      'invalid-value',
      'The new order must list every group exactly once.'
    );
  }
  return {
    ...document,
    groups: document.groups.map(group => ({
      ...group,
      order: position.get(group.id) ?? group.order,
    })),
  };
}

/** Also removes its memberships. The people stay on the map. */
export function removeGroup(
  document: MapDocument,
  groupId: GroupId
): MapDocument {
  assertExists(document.groups, groupId, 'group');
  return withPrimaryGroups({
    ...document,
    groups: document.groups.filter(group => group.id !== groupId),
    memberships: document.memberships.filter(
      entry => entry.groupId !== groupId
    ),
  });
}

/** A person's first group becomes their primary group. */
export function addMembership(
  document: MapDocument,
  personId: PersonId,
  groupId: GroupId
): MapDocument {
  const primary = !document.memberships.some(
    entry => entry.personId === personId
  );
  return assertRules({
    ...document,
    memberships: [...document.memberships, { personId, groupId, primary }],
  });
}

function assertMember(
  document: MapDocument,
  personId: PersonId,
  groupId: GroupId
): void {
  const isMember = document.memberships.some(
    entry => entry.personId === personId && entry.groupId === groupId
  );
  if (!isMember) {
    throw new ModelError(
      'not-found',
      `Person ${personId} is not in group ${groupId}.`
    );
  }
}

export function removeMembership(
  document: MapDocument,
  personId: PersonId,
  groupId: GroupId
): MapDocument {
  assertMember(document, personId, groupId);
  return withPrimaryGroups({
    ...document,
    memberships: document.memberships.filter(
      entry => entry.personId !== personId || entry.groupId !== groupId
    ),
  });
}

export function setPrimaryGroup(
  document: MapDocument,
  personId: PersonId,
  groupId: GroupId
): MapDocument {
  assertMember(document, personId, groupId);
  return {
    ...document,
    memberships: document.memberships.map(entry =>
      entry.personId === personId
        ? { ...entry, primary: entry.groupId === groupId }
        : entry
    ),
  };
}
