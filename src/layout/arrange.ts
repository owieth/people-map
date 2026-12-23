import {
  type ClusterBlock,
  type ClusterContent,
  createClusterBlock,
  measureCluster,
  moveClusterBlock,
  type Size,
} from './cluster';
import { right, segmentRect } from './geometry';
import type { Scale } from './scale';
import type { TreeLayout } from './tree-layout';
import type { Rect, TextMeasurer } from './types';

export interface Arrangement extends Size {
  /** Top left corner of the tree, measured from that of the whole drawing. */
  readonly tree: { readonly x: number; readonly y: number };
  readonly blocks: readonly ClusterBlock[];
}

interface ArrangeOptions {
  readonly tree: TreeLayout;
  readonly clusters: readonly ClusterContent[];
  readonly scale: Scale;
  readonly measurer: TextMeasurer;
  readonly available: Size;
}

type Side = 'left' | 'right' | 'top' | 'bottom';

/** A cluster with its number of card columns, by position in the list. */
interface Shape extends Size {
  readonly cluster: number;
  readonly columns: number;
}

/** Clusters above or below the tree, in lines of equal height. */
interface Band extends Size {
  readonly lines: readonly (Size & { readonly shapes: readonly Shape[] })[];
}

/** Clusters beside the tree, all equally wide. */
interface Stack extends Size {
  readonly shapes: readonly Shape[];
  /** Distance from the outer edge of the stack to the box around the tree. */
  readonly reach: number;
  /** Top of the first cluster within the middle part of the drawing. */
  readonly top: number;
}

type Split = Readonly<Record<Side, readonly number[]>>;

interface Candidate extends Size {
  readonly split: Split;
  /** How far it is larger than the page, as a share of the page. */
  readonly overflow: number;
  readonly score: number;
  readonly middle: number;
  readonly top: Band;
  readonly bottom: Band;
  readonly left: Stack;
  readonly right: Stack;
}

/**
 * Up to this number, every split is tried. Above it, only splits that keep the
 * clusters in order, and then moves of single clusters from the best of them.
 */
const MAX_FREE_CLUSTERS = 5;
const MAX_MOVED_CLUSTERS = 12;
const MAX_MOVE_ROUNDS = 6;
const SIDES: readonly Side[] = ['left', 'right', 'bottom', 'top'];
const MAX_CUTS = 10;
const EMPTY_BAND: Band = { width: 0, height: 0, lines: [] };
const EMPTY_STACK: Stack = {
  width: 0,
  height: 0,
  shapes: [],
  reach: 0,
  top: 0,
};

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** Every way to share the clusters among the four sides worth trying. */
function listSplits(count: number): readonly Split[] {
  const all = Array.from({ length: count }, (_, index) => index);
  if (count <= MAX_FREE_CLUSTERS) {
    return Array.from({ length: 4 ** count }, (_, code) => {
      const sideOf = (index: number) => Math.floor(code / 4 ** index) % 4;
      const on = (side: number) => all.filter(index => sideOf(index) === side);
      return { left: on(0), right: on(1), bottom: on(2), top: on(3) };
    });
  }
  const steps = Math.min(count, MAX_CUTS);
  const cuts = Array.from({ length: steps + 1 }, (_, index) =>
    Math.round((index * count) / steps)
  );
  return cuts.flatMap((first, i) =>
    cuts.slice(i).flatMap((second, j) =>
      cuts.slice(i + j).map(third => ({
        left: all.slice(0, first),
        top: all.slice(first, second),
        right: all.slice(second, third),
        bottom: all.slice(third),
      }))
    )
  );
}

/** Every split that differs in the side of one cluster, or swaps two. */
function listMoves(split: Split): readonly Split[] {
  const sideOf = new Map(
    SIDES.flatMap(side => split[side].map(index => [index, side] as const))
  );
  const members = [...sideOf.keys()].sort((a, b) => a - b);
  const change = (changes: ReadonlyMap<number, Side>): Split => {
    const on = (side: Side) =>
      members.filter(
        index => (changes.get(index) ?? sideOf.get(index)) === side
      );
    return {
      left: on('left'),
      right: on('right'),
      bottom: on('bottom'),
      top: on('top'),
    };
  };
  const moves = [...sideOf].flatMap(([index, current]) =>
    SIDES.filter(side => side !== current).map(side =>
      change(new Map([[index, side]]))
    )
  );
  const swaps = [...sideOf].flatMap(([index, side]) =>
    [...sideOf]
      .filter(([other, otherSide]) => other > index && otherSide !== side)
      .map(([other, otherSide]) =>
        change(
          new Map([
            [index, otherSide],
            [other, side],
          ])
        )
      )
  );
  return [...moves, ...swaps];
}

/**
 * How far something beside the tree can move in over the box around it, because
 * the rows of the tree are not equally wide.
 */
function createInsets({ cards, connectors, bounds }: TreeLayout, gap: number) {
  const parts: readonly Rect[] = [
    ...cards.map(card => card.rect),
    ...connectors.flatMap(({ segments }) => segments.map(segmentRect)),
  ];
  const limit = (bounds.width - gap) / 2;
  return (side: 'left' | 'right', from: number, to: number): number => {
    let inset = limit;
    for (const part of parts) {
      const top = part.y - bounds.y;
      if (top >= to + gap || top + part.height <= from - gap) continue;
      const distance =
        side === 'left' ? part.x - bounds.x : right(bounds) - right(part);
      inset = Math.min(inset, distance);
    }
    return inset;
  };
}

/** A drawing that fits beats a balanced one. */
function isBetter(a: Candidate, b: Candidate): boolean {
  const rounding = 1e-9;
  if (Math.abs(a.overflow - b.overflow) > rounding) {
    return a.overflow < b.overflow;
  }
  return a.score < b.score - rounding;
}

/**
 * Finds the most balanced way to place the clusters around the tree, or nothing
 * when they do not fit in the available space.
 */
export function arrange({
  tree,
  clusters,
  scale,
  measurer,
  available,
}: ArrangeOptions): Arrangement | undefined {
  const { width: treeWidth, height: treeHeight } = tree.bounds;
  if (treeWidth > available.width || treeHeight > available.height) {
    return undefined;
  }
  const gap = scale.blockGap;
  const insetOf = createInsets(tree, gap);
  const mostCards = (members: readonly number[]) =>
    Math.max(...members.map(index => clusters[index]?.cards.length ?? 0));

  const shapes = new Map<string, Shape>();
  function shapeOf(cluster: number, wantedColumns: number): Shape {
    const content = clusters[cluster];
    const columns = Math.min(wantedColumns, content?.cards.length ?? 1);
    const key = `${cluster} ${columns}`;
    const known = shapes.get(key);
    if (known) return known;
    const size = content
      ? measureCluster(content, { columns, scale, measurer })
      : { width: 0, height: 0 };
    const shape = { ...size, cluster, columns };
    shapes.set(key, shape);
    return shape;
  }

  function createBand(members: readonly number[], cardRows: number): Band {
    const lines: { shapes: Shape[]; width: number; height: number }[] = [];
    for (const cluster of members) {
      const count = clusters[cluster]?.cards.length ?? 1;
      const shape = shapeOf(cluster, Math.ceil(count / cardRows));
      const line = lines.at(-1);
      if (line && line.width + gap + shape.width <= available.width) {
        line.shapes.push(shape);
        line.width += gap + shape.width;
        line.height = Math.max(line.height, shape.height);
      } else {
        const { width, height } = shape;
        lines.push({ shapes: [shape], width, height });
      }
    }
    return {
      lines,
      width: Math.max(...lines.map(line => line.width)),
      height: sum(lines.map(line => line.height)) + (lines.length - 1) * gap,
    };
  }

  const bands = new Map<string, Band>();
  /** The lowest band that is not wider than the page. */
  function bandOf(members: readonly number[]): Band {
    if (members.length === 0) return EMPTY_BAND;
    const key = members.join();
    const known = bands.get(key);
    if (known) return known;
    const most = mostCards(members);
    let best = createBand(members, most);
    // Skips numbers of rows that give the largest cluster the same columns.
    for (let columns = 2; columns <= most; columns += 1) {
      const cardRows = Math.ceil(most / columns);
      if (Math.ceil(most / cardRows) !== columns) continue;
      const band = createBand(members, cardRows);
      if (band.width > available.width) break;
      if (band.height < best.height - 0.01) best = band;
    }
    bands.set(key, best);
    return best;
  }

  const stacks = new Map<string, Stack>();
  /** The narrowest stack that is not higher than the middle part, if there is one. */
  function stackOf(
    side: 'left' | 'right',
    members: readonly number[],
    maxHeight: number
  ): Stack {
    if (members.length === 0) return EMPTY_STACK;
    const key = `${side} ${members.join()} ${maxHeight}`;
    const known = stacks.get(key);
    if (known) return known;
    const most = mostCards(members);
    let chosen: Omit<Stack, 'reach' | 'top'> | undefined;
    for (let columns = 1; columns <= most; columns += 1) {
      const list = members.map(cluster => shapeOf(cluster, columns));
      const width = Math.max(...list.map(shape => shape.width));
      if (chosen && width > available.width - treeWidth / 2) break;
      const height =
        sum(list.map(shape => shape.height)) + (list.length - 1) * gap;
      chosen = { shapes: list, width, height };
      if (height <= maxHeight) break;
    }
    const { shapes: list, width, height } = chosen ?? EMPTY_STACK;
    const middle = Math.max(treeHeight, height);
    const treeTop = (middle - treeHeight) / 2;
    const places = [(middle - height) / 2, 0, middle - height].map(top => {
      let y = top - treeTop;
      const reaches = list.map(shape => {
        const inset = insetOf(side, y, y + shape.height);
        y += shape.height + gap;
        return width + gap - inset;
      });
      return { top: top - treeTop, reach: Math.max(0, ...reaches) };
    });
    // Centred beside the tree, unless a corner saves clearly more room.
    const place = places.reduce((best, option) =>
      option.reach < best.reach - scale.cardWidth * 0.3 ? option : best
    );
    const stack = { shapes: list, width, height, ...place };
    stacks.set(key, stack);
    return stack;
  }

  function evaluate(split: Split): Candidate {
    const top = bandOf(split.top);
    const bottomBand = bandOf(split.bottom);
    const outside =
      (split.top.length ? top.height + gap : 0) +
      (split.bottom.length ? bottomBand.height + gap : 0);
    const maxMiddle = Math.max(treeHeight, available.height - outside);
    const left = stackOf('left', split.left, maxMiddle);
    const rightStack = stackOf('right', split.right, maxMiddle);
    const middle = Math.max(treeHeight, left.height, rightStack.height);
    const width = Math.max(
      left.reach + treeWidth + rightStack.reach,
      top.width,
      bottomBand.width
    );
    const height = middle + outside;

    const offCenterX = Math.abs(left.reach - rightStack.reach) / 2 / width;
    const offCenterY = Math.abs(top.height - bottomBand.height) / 2 / height;
    const used =
      treeWidth * treeHeight +
      sum(
        [
          ...left.shapes,
          ...rightStack.shapes,
          ...[...top.lines, ...bottomBand.lines].flatMap(line => line.shapes),
        ].map(shape => shape.width * shape.height)
      );
    const score =
      3 * offCenterX +
      offCenterY +
      (1 - used / (width * height)) +
      0.5 * Math.abs(width / available.width - height / available.height) +
      0.4 * (Math.abs(left.height - rightStack.height) / height) +
      (split.top.length ? 0.1 : 0);
    const overflow =
      Math.max(0, width / available.width - 1) +
      Math.max(0, height / available.height - 1);
    return {
      split,
      overflow,
      score,
      width,
      height,
      middle,
      top,
      bottom: bottomBand,
      left,
      right: rightStack,
    };
  }

  function findBest(splits: readonly Split[], start?: Candidate) {
    let best = start;
    for (const split of splits) {
      const candidate = evaluate(split);
      if (!best || isBetter(candidate, best)) best = candidate;
    }
    return best;
  }

  let best = findBest(listSplits(clusters.length));
  if (
    clusters.length > MAX_FREE_CLUSTERS &&
    clusters.length <= MAX_MOVED_CLUSTERS
  ) {
    for (let round = 0; best && round < MAX_MOVE_ROUNDS; round += 1) {
      const next = findBest(listMoves(best.split), best);
      if (next === best) break;
      best = next;
    }
  }
  return best && best.overflow === 0 ? place(best) : undefined;

  function place(candidate: Candidate): Arrangement {
    const { width, height, middle, left, right: rightStack } = candidate;
    const blocks: ClusterBlock[] = [];
    const add = ({ cluster, columns }: Shape, area: Rect) => {
      const content = clusters[cluster];
      if (!content) return;
      const block = createClusterBlock(content, {
        columns,
        scale,
        measurer,
        size: area,
      });
      blocks.push(moveClusterBlock(block, area));
    };
    const addBand = (band: Band, top: number) => {
      let y = top;
      for (const line of band.lines) {
        let x = (width - line.width) / 2;
        for (const shape of line.shapes) {
          add(shape, { x, y, width: shape.width, height: line.height });
          x += shape.width + gap;
        }
        y += line.height + gap;
      }
    };
    const middleTop = candidate.top.height ? candidate.top.height + gap : 0;
    const treePlace = {
      x: (width - left.reach - treeWidth - rightStack.reach) / 2 + left.reach,
      y: middleTop + (middle - treeHeight) / 2,
    };
    const addStack = (stack: Stack, x: number) => {
      let y = treePlace.y + stack.top;
      for (const shape of stack.shapes) {
        add(shape, { x, y, width: stack.width, height: shape.height });
        y += shape.height + gap;
      }
    };
    addBand(candidate.top, 0);
    addStack(left, treePlace.x - left.reach);
    addStack(
      rightStack,
      treePlace.x + treeWidth + rightStack.reach - rightStack.width
    );
    addBand(candidate.bottom, middleTop + middle + gap);
    return { width, height, tree: treePlace, blocks };
  }
}
