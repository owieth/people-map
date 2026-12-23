import { ModelError } from './errors';
import { LIMITS } from './limits';
import type { MapDocument, ParentLink } from './types';

type Path = readonly (string | number)[];

function assertUniqueIds(list: readonly { id: string }[], name: string): void {
  const seen = new Set<string>();
  list.forEach(({ id }, index) => {
    if (seen.has(id)) {
      throw new ModelError('duplicate-id', `The id ${id} is used twice.`, [
        name,
        index,
      ]);
    }
    seen.add(id);
  });
}

function assertLinks(
  links: readonly (readonly [string, string])[],
  name: string,
  people: ReadonlySet<string>
): void {
  const seen = new Set<string>();
  links.forEach(([from, to], index) => {
    const path: Path = [name, index];
    for (const id of [from, to]) {
      if (!people.has(id)) {
        throw new ModelError('not-found', `There is no person ${id}.`, path);
      }
    }
    if (from === to) {
      throw new ModelError(
        'self-link',
        'A person cannot be linked to themselves.',
        path
      );
    }
    const key = `${from} ${to}`;
    if (seen.has(key)) {
      throw new ModelError(
        'duplicate-link',
        'These two people are already linked this way.',
        path
      );
    }
    seen.add(key);
  });
}

function sortedPair([a, b]: readonly [string, string]): readonly [
  string,
  string,
] {
  return a < b ? [a, b] : [b, a];
}

/** Removes people without remaining parents until none are left; a cycle never empties. */
function assertNoAncestorCycle(links: readonly ParentLink[]): void {
  const openParents = new Map<string, number>();
  const childrenOf = new Map<string, string[]>();
  for (const { parentId, childId } of links) {
    openParents.set(parentId, openParents.get(parentId) ?? 0);
    openParents.set(childId, (openParents.get(childId) ?? 0) + 1);
    const children = childrenOf.get(parentId);
    if (children) children.push(childId);
    else childrenOf.set(parentId, [childId]);
  }
  const ready = [...openParents]
    .filter(([, count]) => count === 0)
    .map(([id]) => id);
  let resolved = 0;
  for (let id = ready.pop(); id !== undefined; id = ready.pop()) {
    resolved += 1;
    for (const childId of childrenOf.get(id) ?? []) {
      const remaining = (openParents.get(childId) ?? 0) - 1;
      openParents.set(childId, remaining);
      if (remaining === 0) ready.push(childId);
    }
  }
  if (resolved < openParents.size) {
    throw new ModelError(
      'ancestor-cycle',
      'A person cannot be their own ancestor.',
      ['parentLinks']
    );
  }
}

function assertMemberships(
  document: MapDocument,
  people: ReadonlySet<string>
): void {
  const groups = new Set(document.groups.map(group => group.id));
  const seen = new Set<string>();
  const primaryCount = new Map<string, number>();
  document.memberships.forEach(({ personId, groupId, primary }, index) => {
    const path: Path = ['memberships', index];
    if (!people.has(personId)) {
      throw new ModelError(
        'not-found',
        `There is no person ${personId}.`,
        path
      );
    }
    if (!groups.has(groupId)) {
      throw new ModelError('not-found', `There is no group ${groupId}.`, path);
    }
    const key = `${personId} ${groupId}`;
    if (seen.has(key)) {
      throw new ModelError(
        'duplicate-membership',
        'This person is already in the group.',
        path
      );
    }
    seen.add(key);
    primaryCount.set(
      personId,
      (primaryCount.get(personId) ?? 0) + (primary ? 1 : 0)
    );
  });
  for (const count of primaryCount.values()) {
    if (count !== 1) {
      throw new ModelError(
        'primary-group',
        'A person in groups needs exactly one primary group.',
        ['memberships']
      );
    }
  }
}

function assertLimits(document: MapDocument): void {
  const sizes = [
    ['people', LIMITS.people],
    ['parentLinks', LIMITS.links],
    ['partnerLinks', LIMITS.links],
    ['siblingLinks', LIMITS.links],
    ['groups', LIMITS.groups],
    ['memberships', LIMITS.memberships],
  ] as const;
  for (const [name, limit] of sizes) {
    if (document[name].length > limit) {
      throw new ModelError(
        'limit-reached',
        `A map can hold at most ${limit} ${name}.`,
        [name]
      );
    }
  }
}

/** Operations and imports share this check, so neither can produce a map the other rejects. */
export function assertRules(document: MapDocument): MapDocument {
  assertLimits(document);
  assertUniqueIds(document.people, 'people');
  assertUniqueIds(document.parentLinks, 'parentLinks');
  assertUniqueIds(document.partnerLinks, 'partnerLinks');
  assertUniqueIds(document.siblingLinks, 'siblingLinks');
  assertUniqueIds(document.groups, 'groups');

  const people = new Set(document.people.map(person => person.id));
  if (!people.has(document.centerPersonId)) {
    throw new ModelError(
      'center-person',
      'The person in the middle is missing.',
      ['centerPersonId']
    );
  }
  assertLinks(
    document.parentLinks.map(link => [link.parentId, link.childId]),
    'parentLinks',
    people
  );
  assertLinks(
    document.partnerLinks.map(link => sortedPair(link.personIds)),
    'partnerLinks',
    people
  );
  assertLinks(
    document.siblingLinks.map(link => sortedPair(link.personIds)),
    'siblingLinks',
    people
  );
  assertNoAncestorCycle(document.parentLinks);
  assertMemberships(document, people);
  return document;
}
