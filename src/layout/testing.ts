import { createFamilyIndex, DETAIL_KEYS } from '@/model';
import { showsFullName } from './card';
import { connectFamily } from './connections';
import { createFamilyTree } from './family-tree';
import type {
  ConnectorLayout,
  LayoutInput,
  LayoutResult,
  Point,
  Rect,
  Segment,
} from './types';
import { bottom, right, segmentRect, unionRects } from './geometry';
import type {
  Gender,
  Group,
  MapDocument,
  Membership,
  ParentLink,
  ParentLinkType,
  PartnerLink,
  PartnerLinkType,
  Person,
  SiblingLink,
} from '@/model';
import { textMeasurer } from './text-measurer';
import { fitsPage, MIN_NAME_SIZE } from './page-size';

const TOLERANCE = 0.01;

function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x + TOLERANCE < right(b) &&
    b.x + TOLERANCE < right(a) &&
    a.y + TOLERANCE < bottom(b) &&
    b.y + TOLERANCE < bottom(a)
  );
}

/** Whether there is clear space of at least `gap` around both. */
function areApart(a: Rect, b: Rect, gap: number): boolean {
  return !overlaps(
    {
      x: a.x - gap,
      y: a.y - gap,
      width: a.width + 2 * gap,
      height: a.height + 2 * gap,
    },
    b
  );
}

function contains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x - TOLERANCE &&
    inner.y >= outer.y - TOLERANCE &&
    right(inner) <= right(outer) + TOLERANCE &&
    bottom(inner) <= bottom(outer) + TOLERANCE
  );
}

function isOnEdge(point: Point, rect: Rect): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) <= TOLERANCE;
  const inside =
    point.x >= rect.x - TOLERANCE &&
    point.x <= right(rect) + TOLERANCE &&
    point.y >= rect.y - TOLERANCE &&
    point.y <= bottom(rect) + TOLERANCE;
  return (
    inside &&
    (near(point.x, rect.x) ||
      near(point.x, right(rect)) ||
      near(point.y, rect.y) ||
      near(point.y, bottom(rect)))
  );
}

/** Two lines on top of each other read as one. Crossing at a right angle is fine. */
function runTogether(a: Segment, b: Segment): boolean {
  const [one, other] = [segmentRect(a), segmentRect(b)];
  const isVertical = one.width < TOLERANCE;
  if (isVertical !== other.width < TOLERANCE) return false;
  const [across, along] = isVertical
    ? ([one.x - other.x, ['y', 'height']] as const)
    : ([one.y - other.y, ['x', 'width']] as const);
  const [start, length] = along;
  return (
    Math.abs(across) < 1 &&
    one[start] + TOLERANCE < other[start] + other[length] &&
    other[start] + TOLERANCE < one[start] + one[length]
  );
}

/**
 * Everything a layout promises, checked on the finished geometry. Returns one
 * sentence per broken promise.
 */
export function findProblems(
  { document }: Pick<LayoutInput, 'document'>,
  layout: LayoutResult
): readonly string[] {
  const { page, bounds, cards, connectors, clusters } = layout;
  const problems: string[] = [];
  const check = (isFine: boolean, problem: string) => {
    if (!isFine) problems.push(problem);
  };

  const shown = cards.map(card => card.personId).sort();
  const people = document.people.map(person => person.id).sort();
  check(
    JSON.stringify(shown) === JSON.stringify(people),
    'Not everyone is on the map exactly once.'
  );

  const segments = connectors.flatMap(({ id, segments: parts }) =>
    parts.map(segment => ({ id, segment, rect: segmentRect(segment) }))
  );
  for (const { id, rect } of segments) {
    check(
      rect.width < TOLERANCE || rect.height < TOLERANCE,
      `${id} has a slanted line.`
    );
  }
  segments.forEach((one, index) => {
    for (const other of segments.slice(index + 1)) {
      check(
        one.id === other.id || !runTogether(one.segment, other.segment),
        `${one.id} and ${other.id} run on top of each other.`
      );
    }
  });
  for (const connector of connectors) {
    check(connector.segments.length > 0, `${connector.id} has no line.`);
    check(connector.linkIds.length > 0, `${connector.id} stands for nothing.`);
  }

  const mayCutNames = layout.warnings.some(({ code }) => code === 'names-cut');
  cards.forEach((card, index) => {
    check(
      showsFullName(card) || mayCutNames,
      `The name on ${card.personId} is cut without a warning.`
    );
    for (const other of cards.slice(index + 1)) {
      check(
        !overlaps(card.rect, other.rect),
        `The cards ${card.personId} and ${other.personId} overlap.`
      );
      check(
        card.isCenter ===
          card.rect.width * card.rect.height >
            other.rect.width * other.rect.height ||
          !(card.isCenter || other.isCenter),
        `The card ${other.personId} is as large as the centre card.`
      );
    }
    for (const { id, rect } of segments) {
      check(!overlaps(card.rect, rect), `${id} crosses ${card.personId}.`);
    }
    for (const line of [...card.lines, card.portrait.initials]) {
      const width = textMeasurer.width(line.text, line.style);
      const rect = {
        x: line.anchor === 'middle' ? line.x - width / 2 : line.x,
        y: line.baseline - line.style.size * 0.7,
        width,
        height: line.style.size * 0.9,
      };
      check(
        contains(card.rect, rect),
        `“${line.text}” leaves the card ${card.personId}.`
      );
      check(
        line.role !== 'name' || line.style.size >= MIN_NAME_SIZE,
        `The name on ${card.personId} is too small.`
      );
      check(
        line.role !== 'name' || line.style.size >= layout.smallestNameSize,
        `smallestNameSize is larger than the name on ${card.personId}.`
      );
    }
  });
  check(
    cards.filter(card => card.isCenter).length === 1,
    'There is not exactly one centre card.'
  );

  clusters.forEach((cluster, index) => {
    for (const other of clusters.slice(index + 1)) {
      check(
        areApart(cluster.rect, other.rect, layout.smallestNameSize),
        `The clusters ${cluster.id} and ${other.id} are too close.`
      );
    }
    for (const { id, rect } of segments) {
      check(
        areApart(cluster.rect, rect, layout.smallestNameSize),
        `${id} is too close to ${cluster.id}.`
      );
    }
    const { title } = cluster;
    const width = textMeasurer.width(title.text, title.style);
    const titleRect = {
      x: title.x - width / 2,
      y: title.baseline - title.style.size,
      width,
      height: title.style.size * 1.25,
    };
    check(contains(cluster.rect, titleRect), `The title leaves ${cluster.id}.`);
    for (const card of cards) {
      const isMember = cluster.personIds.includes(card.personId);
      check(
        isMember
          ? contains(cluster.rect, card.rect)
          : areApart(cluster.rect, card.rect, layout.smallestNameSize),
        `${card.personId} is on the wrong side of ${cluster.id}.`
      );
      check(
        !overlaps(titleRect, card.rect),
        `The title of ${cluster.id} covers ${card.personId}.`
      );
    }
  });

  const everything = unionRects([
    ...cards.map(card => card.rect),
    ...clusters.map(cluster => cluster.rect),
    ...segments.map(({ rect }) => rect),
  ]);
  check(contains(bounds, everything), 'Something lies outside the bounds.');
  const printable = {
    x: page.margin,
    y: page.margin,
    width: page.width - 2 * page.margin,
    height: page.height - 2 * page.margin,
  };
  check(
    !fitsPage(layout) || contains(printable, bounds),
    'Something lies in the page margins.'
  );
  return problems;
}

function touches(a: Rect, b: Rect): boolean {
  return (
    a.x <= right(b) + TOLERANCE &&
    b.x <= right(a) + TOLERANCE &&
    a.y <= bottom(b) + TOLERANCE &&
    b.y <= bottom(a) + TOLERANCE
  );
}

/**
 * Whether the finished lines are the ones the family links ask for, and each
 * joins exactly the right people.
 */
export function findWrongLines(
  document: MapDocument,
  layout: LayoutResult
): readonly string[] {
  const family = createFamilyIndex(document);
  const expected = connectFamily(
    document,
    family,
    createFamilyTree(document, family)
  );
  const problems: string[] = [];
  const describe = ({
    id,
    kind,
    linkIds,
    stroke,
  }: Pick<ConnectorLayout, 'id' | 'kind' | 'linkIds' | 'stroke'>) =>
    JSON.stringify([id, kind, linkIds, stroke]);
  if (
    expected.map(describe).join() !== layout.connectors.map(describe).join()
  ) {
    problems.push('The connectors do not match the family links.');
  }

  const rectOf = new Map(
    layout.cards.map(card => [card.personId, card.rect] as const)
  );
  const connectors = new Map(
    layout.connectors.map(connector => [connector.id, connector] as const)
  );
  for (const { id, sources, targets } of expected) {
    const parts = (connectors.get(id)?.segments ?? []).map(segmentRect);
    const [start] = parts;
    const joined = new Set(start ? [start] : []);
    for (const part of joined) {
      for (const other of parts) if (touches(part, other)) joined.add(other);
    }
    if (joined.size !== parts.length) problems.push(`${id} is broken.`);

    const people = new Set([
      ...sources.flatMap(source => (source.length === 1 ? source : [])),
      ...targets,
    ]);
    for (const [person, rect] of rectOf) {
      const isJoined = parts.some(part => touches(part, rect));
      if (isJoined !== people.has(person)) {
        problems.push(
          `${id} ${isJoined ? 'touches' : 'does not reach'} ${person}.`
        );
      }
    }
    for (const [left, rightId] of sources) {
      const [a, b] = [rectOf.get(left), rectOf.get(rightId ?? '')];
      if (!a || !b) continue;
      const between = {
        x: right(a),
        y: a.y + a.height / 2,
        width: b.x - right(a),
        height: 0,
      };
      if (!parts.some(part => touches(part, between))) {
        problems.push(`${id} does not start between ${left} and ${rightId}.`);
      }
    }
  }
  return problems;
}

/** Whether every line of a connector ends at a card or at another part of itself. */
export function findLooseEnds(layout: LayoutResult): readonly string[] {
  return layout.connectors.flatMap(({ id, segments }) => {
    const loose = segments.flatMap(segment =>
      [segment.from, segment.to].filter(
        end =>
          !layout.cards.some(card => isOnEdge(end, card.rect)) &&
          !segments.some(
            other => other !== segment && isOnEdge(end, segmentRect(other))
          ) &&
          !layout.connectors.some(
            other =>
              other.kind === 'partner' &&
              other.segments.some(part => isOnEdge(end, segmentRect(part)))
          )
      )
    );
    return loose.map(({ x, y }) => `${id} ends at ${x}, ${y}.`);
  });
}

/** Small and seeded, so a failing map can be drawn again from its number. */
export function createRandom(seed: number) {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  return {
    chance: (probability: number) => next() < probability,
    /** Both ends included. */
    integer: (from: number, to: number) =>
      from + Math.floor(next() * (to - from + 1)),
    pick: <T>(items: readonly [T, ...T[]]): T =>
      items[Math.floor(next() * items.length)] ?? items[0],
    shuffle: <T>(items: readonly T[]): readonly T[] =>
      items
        .map(item => ({ item, key: next() }))
        .sort((a, b) => a.key - b.key)
        .map(({ item }) => item),
  };
}

type Random = ReturnType<typeof createRandom>;

const FIRST_NAMES = [
  'Ada',
  'Bartholomew',
  'Clara',
  'Dev',
  'Eleanor',
  'Finn',
  'Georgina',
  'Hugo',
  'Iris',
  'Jo',
  'Katherine',
  'Leo',
  'Maximiliana',
  'Ned',
  'Olive',
  'Percival',
] as const;
const LAST_NAMES = [
  'Ash',
  'Birch',
  'Cavendish-Montgomery',
  'Dale',
  'Elmsworth',
  'Fen',
  'Glenister',
  'Holt',
  'van der Meerwijk',
  'Wolfeschlegelsteinhausen',
] as const;
const JOBS = [
  'Nurse',
  'Primary school teacher',
  'Architect',
  'Head of Customer Operations',
  'Baker',
  'Data analyst',
] as const;
const PLACES = [
  'Bath',
  'Upper Slaughter',
  'York',
  'Newcastle upon Tyne',
  'Ely',
] as const;

function createPeople(random: Random) {
  const people: Person[] = [];
  const add = (gender: Gender = 'unspecified'): string => {
    const id = `p${people.length}`;
    const maybe = <T>(probability: number, value: T) =>
      random.chance(probability) ? value : undefined;
    people.push({
      id,
      name: `${random.pick(FIRST_NAMES)} ${random.pick(LAST_NAMES)}`,
      // Few different values, so that ids have to break ties.
      order: random.integer(0, 30),
      gender,
      nickname: maybe(0.1, 'Bee'),
      job: maybe(0.7, random.pick(JOBS)),
      workplace: maybe(0.4, `${random.pick(LAST_NAMES)} & Co`),
      location: maybe(0.7, random.pick(PLACES)),
      birthday: maybe(0.5, {
        day: random.integer(1, 28),
        month: random.integer(1, 12),
        ...(random.chance(0.6) ? { year: 1900 + random.integer(0, 99) } : {}),
      }),
      deceased: maybe(0.1, true),
    });
    return id;
  };
  return { people, add };
}

/** Families of every shape, including rare and untidy ones, with groups around them. */
export function createRandomMap(
  seed: number,
  page: MapDocument['page'] = {
    paper: 'a3',
    orientation: 'landscape',
    visibleDetails: DETAIL_KEYS,
  }
): MapDocument {
  const random = createRandom(seed);
  const { people, add } = createPeople(random);
  const parentLinks: ParentLink[] = [];
  const partnerLinks: PartnerLink[] = [];
  const siblingLinks: SiblingLink[] = [];

  const addParent = (
    parentId: string,
    childId: string,
    type: ParentLinkType = random.chance(0.1) ? 'adoptive' : 'biological'
  ) => {
    const isKnown = parentLinks.some(
      link => link.parentId === parentId && link.childId === childId
    );
    if (isKnown) return;
    parentLinks.push({
      id: `parent-${parentId}-${childId}`,
      parentId,
      childId,
      type,
    });
  };
  const pair = (a: string, b: string, type?: PartnerLinkType) => {
    const isKnown = partnerLinks.some(
      ({ personIds }) => personIds.includes(a) && personIds.includes(b)
    );
    if (isKnown || a === b) return;
    partnerLinks.push({
      id: `partner-${a}-${b}`,
      personIds: random.chance(0.5) ? [a, b] : [b, a],
      type:
        type ??
        random.pick(['married', 'partner', 'divorced', 'separated', 'widowed']),
    });
  };

  /** Up to three parents, their former and new partners, and their children. */
  const growUp = (child: string, depth: number) => {
    const parents = random.chance(0.85)
      ? [add(random.pick(['male', 'unspecified', 'female']))]
      : [];
    if (random.chance(0.8)) parents.push(add(random.pick(['female', 'male'])));
    if (random.chance(0.06)) parents.push(add());
    parents.forEach(parent => addParent(parent, child));
    const [first, second] = parents;
    if (first && second && random.chance(0.85)) pair(first, second);
    for (let count = random.integer(0, 3); count > 0; count -= 1) {
      if (parents.length === 0) break;
      const sibling = add();
      parents.forEach(parent => addParent(parent, sibling));
    }
    for (const parent of parents) {
      if (depth > 0 && random.chance(0.75)) growUp(parent, depth - 1);
      if (!random.chance(0.25)) continue;
      const newPartner = add(random.pick(['female', 'male']));
      pair(parent, newPartner);
      if (random.chance(0.3)) addParent(newPartner, child, 'step');
      if (random.chance(0.5)) {
        const half = add();
        addParent(parent, half);
        if (random.chance(0.8)) addParent(newPartner, half);
      }
      if (random.chance(0.3)) addParent(newPartner, add());
    }
    if (parents.length === 0 || random.chance(0.1)) {
      const siblings = [child];
      for (let count = random.integer(0, 3); count > 0; count -= 1) {
        const sibling = add();
        for (const other of siblings) {
          siblingLinks.push({
            id: `sibling-${other}-${sibling}`,
            personIds: [other, sibling],
          });
        }
        siblings.push(sibling);
      }
    }
  };

  const center = add();
  growUp(center, 1);
  for (let count = random.integer(0, 3); count > 0; count -= 1) {
    const partner = add();
    pair(center, partner);
    if (random.chance(0.6)) growUp(partner, 0);
    for (let kids = random.integer(0, 3); kids > 0; kids -= 1) {
      const kid = add();
      if (random.chance(0.85)) addParent(center, kid);
      if (random.chance(0.85)) addParent(partner, kid);
      if (random.chance(0.15)) addParent(kid, add());
    }
  }
  // Relatives who are related in a second way, such as cousins who married.
  if (random.chance(0.15)) {
    pair(`p${random.integer(0, people.length - 1)}`, center);
  }

  const groups: Group[] = [];
  const memberships: Membership[] = [];
  for (let count = random.integer(0, 4); count > 0; count -= 1) {
    const groupId = `g${groups.length}`;
    groups.push({
      id: groupId,
      name: random.pick(['University friends', 'Work', 'Choir', 'Chess club']),
      type: random.pick(['friends', 'work', 'club', 'other']),
      order: random.integer(0, 3),
    });
    for (let size = random.integer(0, 9); size > 0; size -= 1) {
      const isKnown = random.chance(0.15);
      const personId = isKnown
        ? `p${random.integer(0, people.length - 1)}`
        : add();
      const own = memberships.filter(
        membership => membership.personId === personId
      );
      if (own.some(membership => membership.groupId === groupId)) continue;
      memberships.push({ personId, groupId, primary: own.length === 0 });
    }
  }
  for (let count = random.integer(0, 2); count > 0; count -= 1) add();

  return {
    schemaVersion: 1,
    id: `random-${seed}`,
    title: `Random map ${seed}`,
    centerPersonId: center,
    revision: 0,
    page,
    people,
    parentLinks,
    partnerLinks,
    siblingLinks,
    groups,
    memberships,
  };
}

/**
 * Families that need much width: the parents have parted and found new partners,
 * the centre person has a former and a current partner, and that partner has
 * several siblings. Everyone may have children, and there can be groups.
 */
export function createWideFamily(seed: number): MapDocument {
  const random = createRandom(seed);
  const { people, add } = createPeople(random);
  const parentLinks: ParentLink[] = [];
  const partnerLinks: PartnerLink[] = [];
  const addChild = (parents: readonly string[], childId = add()) => {
    for (const parentId of parents) {
      const id = `parent-${parentId}-${childId}`;
      parentLinks.push({ id, parentId, childId, type: 'biological' });
    }
  };
  const addChildren = (
    parents: readonly string[],
    from: number,
    to: number
  ) => {
    for (let count = random.integer(from, to); count > 0; count -= 1)
      addChild(parents);
  };
  const pair = (a: string, b: string, type: PartnerLinkType) => {
    partnerLinks.push({ id: `partner-${a}-${b}`, personIds: [a, b], type });
  };

  const center = add();
  const [father, mother] = [add('male'), add('female')];
  pair(father, mother, 'divorced');
  addChild([father, mother], center);
  addChildren([father, mother], 0, 3);
  for (const parent of [father, mother]) {
    const newPartner = add();
    pair(parent, newPartner, 'married');
    addChildren([parent, newPartner], 1, 3);
    if (random.chance(0.4)) addChildren([newPartner], 1, 2);
    if (random.chance(0.4)) {
      const grandparents = [add('male'), add('female')] as const;
      pair(...grandparents, 'married');
      addChild(grandparents, parent);
    }
  }

  const [former, partner] = [add(), add()];
  pair(center, former, 'divorced');
  pair(center, partner, 'married');
  addChildren([center, former], 0, 2);
  addChildren([center, partner], 0, 3);
  const inLaws = [add('male'), add('female')] as const;
  pair(...inLaws, 'married');
  addChild(inLaws, partner);
  addChildren(inLaws, 2, 5);

  const groups: Group[] = [];
  const memberships: Membership[] = [];
  for (let count = random.integer(0, 3); count > 0; count -= 1) {
    const groupId = `g${groups.length}`;
    groups.push({
      id: groupId,
      name: random.pick(['University friends', 'Work', 'Choir', 'Chess club']),
      type: 'friends',
      order: groups.length,
    });
    for (let size = random.integer(1, 7); size > 0; size -= 1)
      memberships.push({ personId: add(), groupId, primary: true });
  }

  return {
    schemaVersion: 1,
    id: `wide-${seed}`,
    title: `Wide family ${seed}`,
    centerPersonId: center,
    revision: 0,
    page: {
      paper: 'a4',
      orientation: 'portrait',
      visibleDetails: DETAIL_KEYS,
    },
    people,
    parentLinks,
    partnerLinks,
    siblingLinks: [],
    groups,
    memberships,
  };
}

/** One long row that cannot be stacked: someone with many former partners. */
export function createLongRow(
  partnerCount: number,
  page: MapDocument['page'] = {
    paper: 'a4',
    orientation: 'portrait',
    visibleDetails: [],
  }
): MapDocument {
  const partnerIds = Array.from({ length: partnerCount }, (_, i) => `p${i}`);
  return {
    schemaVersion: 1,
    id: 'long-row',
    title: 'Long row',
    centerPersonId: 'center',
    revision: 0,
    page,
    people: ['center', ...partnerIds].map((id, order) => ({
      id,
      name: `Robin Hale ${order}`,
      order,
    })),
    parentLinks: [],
    partnerLinks: partnerIds.map(id => ({
      id: `partner-${id}`,
      personIds: ['center', id],
      type: 'divorced',
    })),
    siblingLinks: [],
    groups: [],
    memberships: [],
  };
}

/** The same map with every stored list, and the ends of every pair, in another order. */
export function shuffleMap(document: MapDocument, seed: number): MapDocument {
  const random = createRandom(seed);
  const swap = <T extends { readonly personIds: readonly [string, string] }>(
    link: T
  ): T => ({
    ...link,
    personIds: random.chance(0.5)
      ? link.personIds
      : [link.personIds[1], link.personIds[0]],
  });
  return {
    ...document,
    page: {
      ...document.page,
      visibleDetails: random.shuffle(document.page.visibleDetails),
    },
    people: random.shuffle(document.people),
    parentLinks: random.shuffle(document.parentLinks),
    partnerLinks: random.shuffle(document.partnerLinks).map(swap),
    siblingLinks: random.shuffle(document.siblingLinks).map(swap),
    groups: random.shuffle(document.groups),
    memberships: random.shuffle(document.memberships),
  };
}
