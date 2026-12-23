import type { GroupId, MapDocument, PersonId } from '@/model';
import { type Relation, relationsToAdd } from './add-person';

/** What an input on the map adds. */
export type Target =
  | {
      readonly kind: 'relative';
      readonly personId: PersonId;
      readonly relation: Relation;
      /** Where the input opened. It stays there when the zoom changes. */
      readonly isDocked: boolean;
    }
  | { readonly kind: 'group' }
  | {
      readonly kind: 'member';
      readonly groupId: GroupId;
      /** Where the input opened. It stays there when the group moves. */
      readonly from: 'new-group' | 'empty-group' | 'cluster';
    };

export const RELATION_NAMES: Readonly<Record<Relation, string>> = {
  father: 'Father',
  mother: 'Mother',
  sibling: 'Sibling',
  partner: 'Partner',
  child: 'Child',
};

/** Where the input of a target opens, in place of a button. */
export function placeOf(target: Target): string {
  if (target.kind === 'member' && target.from === 'empty-group')
    return `empty ${target.groupId}`;
  return buttonOf(target);
}

/**
 * The button that takes the focus back. An empty group and its later cluster
 * count as the same one, because only one of them is there.
 */
export function buttonOf(target: Target): string {
  if (target.kind === 'relative') return target.relation;
  if (target.kind === 'group' || target.from === 'new-group') return 'group';
  return `member ${target.groupId}`;
}

/**
 * The group whose input opened while it was empty. The input stays there when the
 * group gets its place on the map, and stands for the button of both.
 */
export function findFilledGroup(target: Target | null): GroupId | undefined {
  return target?.kind === 'member' && target.from === 'empty-group'
    ? target.groupId
    : undefined;
}

/** Undo, or a change in the details panel, can remove what a target adds to. */
export function canAddTo(target: Target, map: MapDocument): boolean {
  switch (target.kind) {
    case 'relative':
      return (
        map.people.some(({ id }) => id === target.personId) &&
        relationsToAdd(map, target.personId).includes(target.relation)
      );
    case 'member':
      return map.groups.some(({ id }) => id === target.groupId);
    case 'group':
      return true;
  }
}

export function nameOf(target: Target, map: MapDocument): string {
  if (target.kind === 'relative') return RELATION_NAMES[target.relation];
  if (target.kind === 'group') return 'Group';
  const group = map.groups.find(({ id }) => id === target.groupId);
  return group?.name ?? 'Group';
}
