import {
  addGroup,
  addMembership,
  addParentLink,
  addPartnerLink,
  addPerson,
  addSiblingLink,
  createFamilyIndex,
  type Gender,
  type GroupId,
  type MapDocument,
  type PersonId,
} from '@/model';

export type Relation = 'father' | 'mother' | 'sibling' | 'partner' | 'child';

/** Random in the app; tests pass their own. */
export type CreateId = () => string;

const PARENT_GENDER = { father: 'male', mother: 'female' } as const;

/** What can be added around a person. More than two parents need the details panel. */
export function relationsToAdd(
  map: MapDocument,
  personId: PersonId
): readonly Relation[] {
  const parents = knownParentsOf(map, personId);
  const isMissing = (gender: Gender) =>
    parents.length < 2 &&
    !parents.some(({ person }) => person.gender === gender);
  return [
    ...(['father', 'mother'] as const).filter(relation =>
      isMissing(PARENT_GENDER[relation])
    ),
    'sibling',
    'partner',
    'child',
  ];
}

/** What the input asks for after someone was added. */
export function nextRelation(
  map: MapDocument,
  personId: PersonId,
  added: Relation
): Relation {
  if (added === 'sibling' || added === 'child') return added;
  if (added === 'partner') return 'child';
  const [next = 'sibling'] = relationsToAdd(map, personId);
  return next;
}

/** Adds a new person with every link that follows from the relation. */
export function addRelative(
  map: MapDocument,
  personId: PersonId,
  relation: Relation,
  name: string,
  createId: CreateId
): MapDocument {
  const id = createId();
  switch (relation) {
    case 'father':
    case 'mother':
      return addParent(
        addPerson(map, { id, name, gender: PARENT_GENDER[relation] }),
        personId,
        id,
        createId
      );
    case 'sibling':
      return addSibling(addPerson(map, { id, name }), personId, id, createId);
    case 'partner':
      return addPartnerLink(addPerson(map, { id, name }), {
        id: createId(),
        personIds: [personId, id],
        type: 'partner',
      });
    case 'child':
      return addChild(addPerson(map, { id, name }), personId, id, createId);
  }
}

export function addMember(
  map: MapDocument,
  groupId: GroupId,
  name: string,
  createId: CreateId
): MapDocument {
  const id = createId();
  return addMembership(addPerson(map, { id, name }), id, groupId);
}

/** A name that is already used opens that group, so empty groups can be filled. */
export function findGroup(map: MapDocument, name: string) {
  const normalize = (text: string) => text.trim().toLocaleLowerCase('en');
  return map.groups.find(group => normalize(group.name) === normalize(name));
}

export function addNamedGroup(
  map: MapDocument,
  id: GroupId,
  name: string
): MapDocument {
  return addGroup(map, { id, name, type: 'other' });
}

function knownParentsOf(map: MapDocument, personId: PersonId) {
  return createFamilyIndex(map)
    .parentsOf(personId)
    .filter(({ link }) => link.type !== 'step');
}

/** The new parent is also the parent of everyone joined by sibling links. */
function addParent(
  map: MapDocument,
  personId: PersonId,
  parentId: PersonId,
  createId: CreateId
): MapDocument {
  const siblings = createFamilyIndex(map).linkedSiblingsOf(personId);
  return [personId, ...siblings.map(({ id }) => id)].reduce(
    (current, childId) =>
      addParentLink(current, {
        id: createId(),
        parentId,
        childId,
        type: 'biological',
      }),
    map
  );
}

function addSibling(
  map: MapDocument,
  personId: PersonId,
  siblingId: PersonId,
  createId: CreateId
): MapDocument {
  const parents = knownParentsOf(map, personId);
  const linked = createFamilyIndex(map).linkedSiblingsOf(personId);
  const withParents = parents.reduce(
    (current, { link }) =>
      addParentLink(current, { ...link, id: createId(), childId: siblingId }),
    map
  );
  // Two known parents say it all. With fewer, the sibling links make sure that a
  // parent added later belongs to both.
  if (parents.length >= 2 && linked.length === 0) return withParents;
  return [personId, ...linked.map(({ id }) => id)].reduce(
    (current, otherId) =>
      addSiblingLink(current, {
        id: createId(),
        personIds: [otherId, siblingId],
      }),
    withParents
  );
}

function addChild(
  map: MapDocument,
  personId: PersonId,
  childId: PersonId,
  createId: CreateId
): MapDocument {
  const otherParentId = findOtherParent(map, personId);
  const parentIds = otherParentId ? [personId, otherParentId] : [personId];
  return parentIds.reduce(
    (current, parentId) =>
      addParentLink(current, {
        id: createId(),
        parentId,
        childId,
        type: 'biological',
      }),
    map
  );
}

/**
 * The only current partner. Without any partner links, the only person they
 * already have children with: "+ Mother" and "+ Father" do not link the two.
 */
function findOtherParent(
  map: MapDocument,
  personId: PersonId
): PersonId | undefined {
  const family = createFamilyIndex(map);
  const partners = family.partnersOf(personId);
  const candidates =
    partners.length > 0
      ? partners
          .filter(({ link }) => ['partner', 'married'].includes(link.type))
          .map(({ person }) => person.id)
      : family
          .childrenOf(personId)
          .filter(({ link }) => link.type !== 'step')
          .flatMap(({ person }) => knownParentsOf(map, person.id))
          .map(({ person }) => person.id)
          .filter(id => id !== personId);
  const [only, ...others] = new Set(candidates);
  return others.length === 0 ? only : undefined;
}
