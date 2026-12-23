import {
  createFamilyIndex,
  DETAIL_KEYS,
  type DetailKey,
  type PageSettings,
  type Paper,
  type Person,
  type PersonId,
} from '@/model';
import { type Arrangement, arrange } from './arrange';
import { createCard, getDetail } from './card';
import type { Size } from './cluster';
import { connectFamily } from './connections';
import { createFamilyTree } from './family-tree';
import { planGroups } from './groups';
import { createPage, MIN_NAME_SIZE } from './page-size';
import { createScale, enlargeCard, type Scale } from './scale';
import { measureStacking } from './tree-columns';
import { layoutTree, type TreeLayout } from './tree-layout';
import type { LayoutInput, Page } from './types';

const LARGEST_NAME_SIZE: Readonly<Record<Paper, number>> = { a4: 14, a3: 18 };
/** Below this size, details go before names shrink further. */
const COMFORTABLE_NAME_SIZE = 9;
const NAME_SIZE_STEP = 0.5;
/** When nothing else makes the map fit, names are cut after this many lines. */
const SHORTENED_NAME_LINES = [3, 2];
const MAX_STACK_SIZE = 8;
/** Share of the name size worth giving up for siblings side by side. */
const UNSTACKED_SIZE = 0.75;
/** Growth of the name size that makes up for a tree that is harder to read. */
const MERGED_GAIN = 1.25;
/** How much the space grows per try when the map is larger than the page. */
const EXCESS_STEP = 1.05;
/** From loose to tight; the loosest that fits wins. */
const AIR = [1.5, 1.35, 1.2, 1.1];

/** The order in which details make room. */
const DROP_ORDER: readonly DetailKey[] = [
  'birthday',
  'groups',
  'location',
  'workplace',
  'job',
  'nickname',
];

/** One way to draw the map, from the most generous to the tightest. */
interface Step {
  readonly nameSize: number;
  readonly dropped: readonly DetailKey[];
  /** Unset while every name is in full. */
  readonly maxNameLines?: number;
}

/** Ways to make the tree narrower and taller. */
interface Shape {
  readonly isMerged: boolean;
  readonly cardWidth: number;
}

const PLAIN: Shape = { isMerged: false, cardWidth: 1 };
const MERGED: Shape = { isMerged: true, cardWidth: 1 };
/** Only when the map does not fit otherwise. */
const NARROW: readonly Shape[] = [0.85, 0.75].map(cardWidth => ({
  isMerged: true,
  cardWidth,
}));

interface Drawing {
  /** The most cards on top of each other in the tree. */
  readonly stackSize: number;
  readonly tree: TreeLayout;
  readonly arrangement: Arrangement;
}

export interface Fit {
  readonly page: Page;
  readonly step: Step;
  /** How much larger than the page the drawing is; 1 when it fits. */
  readonly excess: number;
  readonly drawing: Drawing;
}

function listSteps(
  paper: Paper,
  droppable: readonly DetailKey[]
): readonly Step[] {
  const sizes = (from: number, to: number) =>
    Array.from(
      { length: Math.round((from - to) / NAME_SIZE_STEP) + 1 },
      (_, index) => from - index * NAME_SIZE_STEP
    );
  return [
    ...sizes(LARGEST_NAME_SIZE[paper], COMFORTABLE_NAME_SIZE).map(nameSize => ({
      nameSize,
      dropped: [],
    })),
    ...droppable.map((_, index) => ({
      nameSize: COMFORTABLE_NAME_SIZE,
      dropped: droppable.slice(0, index + 1),
    })),
    ...sizes(COMFORTABLE_NAME_SIZE - NAME_SIZE_STEP, MIN_NAME_SIZE).map(
      nameSize => ({ nameSize, dropped: droppable })
    ),
  ];
}

function isWorthMerging(plain: Step, merged: Step): boolean {
  return (
    merged.nameSize >= plain.nameSize * MERGED_GAIN ||
    merged.dropped.length < plain.dropped.length
  );
}

/** The first success, when everything after it would succeed too. */
function findFirst<T, Result>(
  items: readonly T[],
  attempt: (item: T) => Result | undefined
): Result | undefined {
  let found: Result | undefined;
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const item = items[middle];
    const result = item === undefined ? undefined : attempt(item);
    if (result === undefined) {
      low = middle + 1;
    } else {
      found = result;
      high = middle;
    }
  }
  return found;
}

function printableSize({ width, height, margin }: Page): Size {
  return { width: width - 2 * margin, height: height - 2 * margin };
}

/** Prepares everything that is the same on every page. */
export function createFitter({
  document,
  labels,
  measurer,
}: LayoutInput): (settings: PageSettings) => Fit {
  const family = createFamilyIndex(document);
  const tree = createFamilyTree(document, family);
  const connections = connectFamily(document, family, tree);
  const plainStacking = measureStacking(tree, connections, false);
  const mergedStacking = measureStacking(tree, connections, true);
  const isMergeable = mergedStacking.columnCount < plainStacking.columnCount;
  const { clusters, otherGroups } = planGroups(document, tree);
  const groupsOf = (id: PersonId) => otherGroups.get(id) ?? [];
  /** Details nobody has make no room, so dropping them is pointless. */
  const presentDetails = new Set(
    DETAIL_KEYS.filter(key =>
      document.people.some(person =>
        getDetail({ person, otherGroups: groupsOf(person.id) }, key)
      )
    )
  );

  function createPlan(
    scale: Scale,
    details: ReadonlySet<DetailKey>,
    maxNameLines?: number
  ) {
    const createPersonCard = (person: Person) => {
      const isCenter = person.id === document.centerPersonId;
      return createCard(
        {
          person,
          relationship: labels.get(person.id),
          isCenter,
          otherGroups: groupsOf(person.id),
          visibleDetails: details,
        },
        {
          scale: isCenter ? enlargeCard(scale) : scale,
          measurer,
          maxNameLines,
        }
      );
    };
    const cards = new Map(
      document.people.map(person => [person.id, createPersonCard(person)])
    );
    const contents = clusters.map(({ people, ...cluster }) => ({
      ...cluster,
      cards: people.flatMap(({ id }) => cards.get(id) ?? []),
    }));
    const trees = new Map<
      string,
      { readonly tree: TreeLayout; readonly maxWidth: number }
    >();
    /** Pages with enough room for the tree share one drawing. */
    function drawTree(stackSize: number, isMerged: boolean, maxWidth: number) {
      const key = `${stackSize} ${isMerged}`;
      const known = trees.get(key);
      if (
        known &&
        (known.maxWidth === maxWidth ||
          known.tree.naturalWidth <= Math.min(known.maxWidth, maxWidth))
      )
        return known.tree;
      const drawn = layoutTree({
        tree,
        connections,
        cards,
        scale,
        stackSize,
        isMerged,
        maxWidth,
      });
      if (drawn) trees.set(key, { tree: drawn, maxWidth });
      return drawn;
    }

    function drawMap(
      available: Size,
      maxStackSize: number,
      isMerged: boolean
    ): Drawing | undefined {
      const { tallest } = isMerged ? mergedStacking : plainStacking;
      const highest = Math.min(maxStackSize, tallest);
      for (let stackSize = 1; stackSize <= highest; stackSize += 1) {
        const treeLayout = drawTree(stackSize, isMerged, available.width);
        if (!treeLayout) continue;
        const arrangement = arrange({
          tree: treeLayout,
          clusters: contents,
          scale,
          measurer,
          available,
        });
        if (arrangement) return { stackSize, tree: treeLayout, arrangement };
      }
      return undefined;
    }

    /** Whether the tree is wider than this, however its cards are stacked. */
    function isTooWide(maxWidth: number): boolean {
      return !Array.from({ length: MAX_STACK_SIZE }).some((_, index) =>
        drawTree(index + 1, isMergeable, maxWidth)
      );
    }

    return { drawMap, isTooWide };
  }

  type Plan = ReturnType<typeof createPlan>;
  const plans = new Map<string, Plan>();
  function planFor(
    { nameSize, maxNameLines }: Step,
    { air, cardWidth }: { air: number; cardWidth: number },
    details: readonly DetailKey[]
  ): Plan {
    const key = [
      nameSize,
      maxNameLines,
      air,
      cardWidth,
      ...details.toSorted(),
    ].join();
    const plan =
      plans.get(key) ??
      createPlan(
        createScale(nameSize, { air, cardWidth }),
        new Set(details),
        maxNameLines
      );
    plans.set(key, plan);
    return plan;
  }

  function fit(settings: PageSettings): Fit {
    const page = createPage(settings.paper, settings.orientation);
    const printable = printableSize(page);
    const visible = settings.visibleDetails.filter(key =>
      presentDetails.has(key)
    );
    const droppable = DROP_ORDER.filter(key => visible.includes(key));
    const steps = listSteps(settings.paper, droppable);
    const tightest = { nameSize: MIN_NAME_SIZE, dropped: droppable };
    const draw = (
      step: Step,
      {
        available = printable,
        air = 1,
        maxStackSize = MAX_STACK_SIZE,
        shape: { isMerged, cardWidth } = PLAIN,
      }: {
        available?: Size;
        air?: number;
        maxStackSize?: number;
        shape?: Shape;
      } = {}
    ) => {
      const hidden = new Set(step.dropped);
      const details = visible.filter(key => !hidden.has(key));
      return planFor(step, { air, cardWidth }, details).drawMap(
        available,
        maxStackSize,
        isMerged
      );
    };

    const attempts =
      (options: NonNullable<Parameters<typeof draw>[1]> = {}) =>
      (step: Step) => {
        const drawing = draw(step, options);
        return drawing && { step, drawing, shape: options.shape ?? PLAIN };
      };
    type Attempt = NonNullable<ReturnType<ReturnType<typeof attempts>>>;

    /**
     * Smaller names may have made room for the details dropped last. They return
     * in reverse order, so the same details always go first.
     */
    function restoreDetails(attempt: Attempt, available: Size): Attempt {
      let current = attempt;
      while (
        current.step.dropped.length > 0 &&
        current.step.maxNameLines === undefined
      ) {
        const { dropped } = current.step;
        const step = { ...current.step, dropped: dropped.slice(0, -1) };
        const restored = attempts({ available, shape: current.shape })(step);
        if (!restored) break;
        current = restored;
      }
      return current;
    }

    /** One row reads better than a stack, even with slightly smaller names. */
    function unstack(attempt: Attempt): Attempt {
      const { step, drawing } = attempt;
      if (drawing.stackSize === 1 || step.dropped.length > 0) return attempt;
      const smallestName = Math.max(
        COMFORTABLE_NAME_SIZE,
        step.nameSize * UNSTACKED_SIZE
      );
      const flatSteps = steps.filter(
        ({ nameSize, dropped }) =>
          nameSize >= smallestName && dropped.length === 0
      );
      return findFirst(flatSteps, attempts({ maxStackSize: 1 })) ?? attempt;
    }

    function loosen(attempt: Attempt): Attempt {
      const { step, drawing, shape } = attempt;
      const maxStackSize = drawing.stackSize;
      for (const air of AIR) {
        const looser = draw(step, { air, maxStackSize, shape });
        if (looser) return { step, drawing: looser, shape };
      }
      return attempt;
    }

    /** Uses the height of the page when its width keeps the names small. */
    function findLargest(): Attempt | undefined {
      const plain = findFirst(steps, attempts());
      const merged = isMergeable
        ? findFirst(steps, attempts({ shape: MERGED }))
        : undefined;
      if (plain && merged) {
        return isWorthMerging(plain.step, merged.step) ? merged : plain;
      }
      return (
        plain ??
        merged ??
        findFirst(listNarrowShapes(), shape =>
          findFirst(steps, attempts({ shape }))
        )
      );
    }

    /** Narrow cards only help when it is the tree that is too wide. */
    function listNarrowShapes(): readonly Shape[] {
      const hidden = new Set(droppable);
      const details = visible.filter(key => !hidden.has(key));
      const plan = planFor(tightest, { air: 1, cardWidth: 1 }, details);
      return plan.isTooWide(printable.width) ? NARROW : [];
    }

    /** From easy to read to narrow. */
    function listShapes(): readonly Shape[] {
      return [PLAIN, ...(isMergeable ? [MERGED] : []), ...listNarrowShapes()];
    }

    /** Cut names do not always need less room, so they are tried one by one. */
    function cutNames(): Attempt | undefined {
      for (const maxNameLines of SHORTENED_NAME_LINES) {
        for (const shape of listShapes()) {
          const attempt = attempts({ shape })({ ...tightest, maxNameLines });
          if (attempt) return attempt;
        }
      }
      return undefined;
    }

    const describe = ({ step, drawing }: Attempt, excess: number): Fit => ({
      page,
      step,
      excess,
      drawing,
    });

    const largest = findLargest() ?? cutNames();
    if (largest) {
      return describe(loosen(unstack(restoreDetails(largest, printable))), 1);
    }
    const shapes = listShapes();
    for (let excess = EXCESS_STEP; ; excess *= EXCESS_STEP) {
      const available = {
        width: printable.width * excess,
        height: printable.height * excess,
      };
      for (const shape of shapes) {
        const attempt = attempts({ available, shape })(tightest);
        if (!attempt) continue;
        return describe(restoreDetails(attempt, available), excess);
      }
    }
  }

  return fit;
}
