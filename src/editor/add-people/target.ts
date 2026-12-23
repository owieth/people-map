import type { GroupId, MapDocument, PersonId } from '@/model';
import type { Relation } from './add-person';

/** What an input on the map adds. */
export type Target =
  | {
      readonly kind: 'relative';
      readonly personId: PersonId;
      readonly relation: Relation;
    }
  | { readonly kind: 'group' }
  | {
      readonly kind: 'member';
      readonly groupId: GroupId;
      /** Opened from "+ Group", so the input stays there. */
      readonly isNewGroup: boolean;
    };

export const RELATION_NAMES: Readonly<Record<Relation, string>> = {
  father: 'Father',
  mother: 'Mother',
  sibling: 'Sibling',
  partner: 'Partner',
  child: 'Child',
};

/** The button a target belongs to, which its input replaces while it is open. */
export function placeOf(target: Target): string {
  if (target.kind === 'relative') return target.relation;
  if (target.kind === 'group' || target.isNewGroup) return 'group';
  return `member ${target.groupId}`;
}

export function nameOf(target: Target, map: MapDocument): string {
  if (target.kind === 'relative') return RELATION_NAMES[target.relation];
  if (target.kind === 'group') return 'Group';
  const group = map.groups.find(({ id }) => id === target.groupId);
  return group?.name ?? 'Group';
}
