import {
  addParentLink,
  addPartnerLink,
  addSiblingLink,
  createFamilyIndex,
  type MapDocument,
  type ModelError,
  type ParentLinkType,
  type PartnerLinkType,
  type PersonId,
  removeSiblingLink,
} from '@/model';

export type RelationKind = 'parent' | 'child' | 'partner' | 'sibling';

export type NewRelation =
  | { readonly kind: 'parent' | 'child'; readonly type: ParentLinkType }
  | { readonly kind: 'partner'; readonly type: PartnerLinkType }
  | { readonly kind: 'sibling' };

const newId = () => crypto.randomUUID();

/** Joins everyone on both sides, so removing one person later splits nobody. */
function joinSiblings(
  document: MapDocument,
  personId: PersonId,
  otherId: PersonId
): MapDocument {
  const family = createFamilyIndex(document);
  const sideOf = (id: PersonId) => [
    id,
    ...family.linkedSiblingsOf(id).map(person => person.id),
  ];
  const mine = sideOf(personId);
  // Already joined: let the model explain it.
  if (mine.includes(otherId)) {
    return addSiblingLink(document, {
      id: newId(),
      personIds: [personId, otherId],
    });
  }
  return mine
    .flatMap(first => sideOf(otherId).map(second => [first, second] as const))
    .reduce(
      (map, personIds) => addSiblingLink(map, { id: newId(), personIds }),
      document
    );
}

/** `otherId` becomes the parent, child, partner or sibling of `personId`. */
export function addRelation(
  document: MapDocument,
  personId: PersonId,
  otherId: PersonId,
  relation: NewRelation
): MapDocument {
  switch (relation.kind) {
    case 'parent':
      return addParentLink(document, {
        id: newId(),
        parentId: otherId,
        childId: personId,
        type: relation.type,
      });
    case 'child':
      return addParentLink(document, {
        id: newId(),
        parentId: personId,
        childId: otherId,
        type: relation.type,
      });
    case 'partner':
      return addPartnerLink(document, {
        id: newId(),
        personIds: [personId, otherId],
        type: relation.type,
      });
    case 'sibling':
      return joinSiblings(document, personId, otherId);
  }
}

/** Sibling links form a circle, so one person leaves it as a whole. */
export function leaveSiblings(
  document: MapDocument,
  personId: PersonId
): MapDocument {
  return document.siblingLinks
    .filter(link => link.personIds.includes(personId))
    .reduce((map, link) => removeSiblingLink(map, link.id), document);
}

/** Says in plain words why two people cannot be linked. */
export function explainRejectedLink(
  { code }: ModelError,
  kind: RelationKind,
  person: string,
  other: string
): string {
  if (code === 'duplicate-link' && kind === 'sibling')
    return `${other} and ${person} are already siblings.`;
  if (code === 'duplicate-link') {
    return `${other} is already linked to ${person} this way. You can change that link in the list above.`;
  }
  if (code === 'ancestor-cycle') {
    const [parent, child] =
      kind === 'parent' ? [other, person] : [person, other];
    return `${parent} already comes after ${child} in the family, as a child, grandchild or further down. The same person cannot also be the parent.`;
  }
  if (code === 'limit-reached') return 'This map cannot hold more links.';
  return 'These two people cannot be linked this way.';
}
