import type {
  FamilyIndex,
  LinkId,
  MapDocument,
  ParentLinkType,
  PartnerLinkType,
  PersonId,
} from '@/model';
import type { FamilyTree } from './family-tree';
import type { ConnectorLayout } from './types';

/** Where a line leaves the upper row: one card, or between two partners. */
export type Source = readonly [PersonId] | readonly [PersonId, PersonId];

/** What a connector joins, before anything has a position. */
export interface Connection extends Pick<
  ConnectorLayout,
  'id' | 'kind' | 'linkIds' | 'stroke'
> {
  /** `row` is a straight line between neighbours; `gap` runs above row `row`. */
  readonly route: 'row' | 'gap';
  readonly row: number;
  readonly sources: readonly Source[];
  readonly targets: readonly PersonId[];
}

interface Position {
  readonly row: number;
  readonly index: number;
}

const PARTNER_STROKE: Readonly<
  Record<PartnerLinkType, ConnectorLayout['stroke']>
> = {
  partner: 'solid',
  married: 'solid',
  widowed: 'solid',
  separated: 'dashed',
  divorced: 'dashed',
};

/** Parents of one kind share a line to their child, such as both adoptive parents. */
const PARENT_KIND: Readonly<Record<ParentLinkType, string>> = {
  biological: 'birth',
  unknown: 'birth',
  adoptive: 'adoptive',
  step: 'step',
};

function addTo<Key, Value>(
  map: Map<Key, Value[]>,
  key: Key,
  value: Value
): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

function connectPartners(
  document: MapDocument,
  positions: ReadonlyMap<PersonId, Position>
): readonly Connection[] {
  return document.partnerLinks.flatMap((link): Connection[] => {
    const [a, b] = link.personIds.toSorted(
      (one, other) =>
        (positions.get(one)?.index ?? 0) - (positions.get(other)?.index ?? 0)
    );
    const left = a === undefined ? undefined : positions.get(a);
    const right = b === undefined ? undefined : positions.get(b);
    if (!a || !b || !left || !right || left.row !== right.row) return [];
    const isNextTo = right.index - left.index === 1;
    return [
      {
        id: `partner:${link.id}`,
        kind: 'partner',
        linkIds: [link.id],
        stroke: PARTNER_STROKE[link.type],
        route: isNextTo ? 'row' : 'gap',
        row: isNextTo ? left.row : left.row + 1,
        sources: [[a], [b]],
        targets: [],
      },
    ];
  });
}

function indexById(
  row: FamilyTree['rows'][number]
): ReadonlyMap<PersonId, number> {
  return new Map(row.map(({ person }, index) => [person.id, index]));
}

function connectParents(
  tree: FamilyTree,
  family: FamilyIndex,
  couples: ReadonlySet<string>
): readonly Connection[] {
  return tree.rows.flatMap((children, row) => {
    const parentIndex = indexById(tree.rows[row - 1] ?? []);
    const childrenOf = new Map<string, PersonId[]>();
    const parentsOf = new Map<string, readonly PersonId[]>();
    const linksOf = new Map<string, LinkId[]>();
    for (const { person: child } of children) {
      const byKind = new Map<string, PersonId[]>();
      const links = new Map<string, LinkId[]>();
      const known = family
        .parentsOf(child.id)
        .filter(({ person }) => parentIndex.has(person.id));
      const solid = known
        .filter(({ link }) => link.type !== 'step')
        .map(({ person }) => person.id)
        .sort((a, b) => (parentIndex.get(a) ?? 0) - (parentIndex.get(b) ?? 0));
      // A birth parent and a partner who adopted the child are one couple.
      const isOneCouple = solid.length === 2 && couples.has(solid.join(' '));
      for (const { person: parent, link } of known) {
        const kind =
          isOneCouple && link.type !== 'step'
            ? 'couple'
            : PARENT_KIND[link.type];
        addTo(byKind, kind, parent.id);
        addTo(links, kind, link.id);
      }
      for (const [kind, parents] of byKind) {
        const sorted = parents.toSorted(
          (a, b) => (parentIndex.get(a) ?? 0) - (parentIndex.get(b) ?? 0)
        );
        // Birth and adopted children of the same couple share a line, too.
        const stroke = kind === 'step' ? 'dashed' : 'solid';
        const key = `${stroke}:${sorted.join('+')}`;
        parentsOf.set(key, sorted);
        addTo(childrenOf, key, child.id);
        for (const link of links.get(kind) ?? []) addTo(linksOf, key, link);
      }
    }
    return [...parentsOf].map(([key, parents]): Connection => {
      const sources: Source[] = [];
      for (let index = 0; index < parents.length; index += 1) {
        const parent = parents[index];
        const next = parents[index + 1];
        if (parent === undefined) continue;
        if (next !== undefined && couples.has(`${parent} ${next}`)) {
          sources.push([parent, next]);
          index += 1;
        } else {
          sources.push([parent]);
        }
      }
      return {
        id: `parent:${key}`,
        kind: 'parent',
        linkIds: (linksOf.get(key) ?? []).sort(),
        stroke: key.startsWith('dashed') ? 'dashed' : 'solid',
        route: 'gap',
        row,
        sources,
        targets: childrenOf.get(key) ?? [],
      };
    });
  });
}

/** Joins siblings who are not already joined by a line from a shared parent. */
function connectSiblings(
  document: MapDocument,
  tree: FamilyTree,
  parentConnections: readonly Connection[]
): readonly Connection[] {
  return tree.rows.flatMap((people, row) => {
    const index = indexById(people);
    const ids = [...index.keys()];
    const links = document.siblingLinks.filter(({ personIds }) =>
      personIds.every(id => index.has(id))
    );
    if (links.length === 0) return [];

    const groupOf = new Map(ids.map(id => [id, id]));
    const merge = (from: PersonId, to: PersonId) => {
      const [old, kept] = [groupOf.get(from), groupOf.get(to)];
      if (old === undefined || kept === undefined || old === kept) return;
      for (const [id, group] of groupOf)
        if (group === old) groupOf.set(id, kept);
    };
    const childOf = new Map<PersonId, PersonId>();
    for (const connection of parentConnections) {
      if (connection.row !== row) continue;
      for (const parent of connection.sources.flat()) {
        for (const child of connection.targets) {
          merge(child, childOf.get(parent) ?? child);
          childOf.set(parent, child);
        }
      }
    }
    const byParents = new Map(groupOf);
    const missing = links.filter(
      ({ personIds: [a, b] }) => byParents.get(a) !== byParents.get(b)
    );
    missing.forEach(({ personIds: [a, b] }) => merge(a, b));

    return [...new Set(groupOf.values())].flatMap((group): Connection[] => {
      const members = ids.filter(id => groupOf.get(id) === group);
      const seen = new Set<PersonId | undefined>();
      // The centre person speaks for siblings who share a line from a parent.
      const targets = members
        .toSorted(
          (a, b) =>
            Number(b === document.centerPersonId) -
            Number(a === document.centerPersonId)
        )
        .filter(id => {
          const parentGroup = byParents.get(id);
          if (seen.has(parentGroup)) return false;
          seen.add(parentGroup);
          return true;
        })
        .sort((a, b) => (index.get(a) ?? 0) - (index.get(b) ?? 0));
      if (targets.length < 2) return [];
      const linkIds = missing
        .filter(({ personIds: [a] }) => groupOf.get(a) === group)
        .map(link => link.id)
        .sort();
      return [
        {
          id: `sibling:${linkIds[0] ?? group}`,
          kind: 'sibling',
          linkIds,
          stroke: 'solid',
          route: 'gap',
          row,
          sources: [],
          targets,
        },
      ];
    });
  });
}

/** Every line of the tree, in an order that does not depend on the stored lists. */
export function connectFamily(
  document: MapDocument,
  family: FamilyIndex,
  tree: FamilyTree
): readonly Connection[] {
  const positions = new Map(
    tree.rows.flatMap((people, row) =>
      people.map(({ person }, index) => [person.id, { row, index }] as const)
    )
  );
  const partners = connectPartners(document, positions);
  const couples = new Set(
    partners
      .filter(({ route }) => route === 'row')
      .map(({ sources }) => sources.flat().join(' '))
  );
  const parents = connectParents(tree, family, couples);
  const siblings = connectSiblings(document, tree, parents);
  return [...partners, ...parents, ...siblings].sort((a, b) =>
    a.id < b.id ? -1 : 1
  );
}
