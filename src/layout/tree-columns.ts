import type { PersonId } from '@/model';
import type { Connection } from './connections';
import type { FamilyTree } from './family-tree';
import type { Scale } from './scale';

/** Cards on top of each other that hang on the same line. */
interface Stack {
  readonly personIds: readonly PersonId[];
  /** Where their line runs, measured from the left edge of the column. */
  readonly lineX: number;
}

/** One card, or stacks of cards along lines on their left. */
export interface Column {
  /** From top to bottom. */
  readonly personIds: readonly PersonId[];
  readonly stacks: readonly Stack[];
  readonly branch: string;
  readonly width: number;
  /** Room for the lines of the stacks, left of their cards. */
  readonly inset: number;
}

export function isStack(column: Column): boolean {
  return column.personIds.length > 1;
}

export interface PlacedColumn extends Column {
  /** Left edge, including the inset. */
  readonly x: number;
}

interface ColumnOptions {
  readonly tree: FamilyTree;
  readonly connections: readonly Connection[];
  readonly widthOf: (id: PersonId) => number;
  readonly scale: Scale;
  /** The most cards on top of each other. */
  readonly stackSize: number;
  /** Whether siblings with different parents may share a column. */
  readonly isMerged?: boolean;
}

/** The only line of someone who is just a child or sibling; others never stack. */
function findStackKeys(
  connections: readonly Connection[],
  centerId: PersonId
): ReadonlyMap<PersonId, string> {
  const keys = new Map<PersonId, string | null>([[centerId, null]]);
  for (const { id, sources, targets, kind } of connections) {
    for (const source of sources.flat()) keys.set(source, null);
    for (const target of targets) {
      const isOnlyLine = kind !== 'partner' && !keys.has(target);
      keys.set(target, isOnlyLine ? id : null);
    }
  }
  return new Map(
    [...keys].flatMap(([person, key]) => (key === null ? [] : [[person, key]]))
  );
}

function splitEvenly<T>(items: readonly T[], size: number): readonly T[][] {
  const count = Math.ceil(items.length / size);
  if (count <= 1) return [[...items]];
  return Array.from({ length: count }, (_, index) =>
    items.slice(
      Math.ceil((index * items.length) / count),
      Math.ceil(((index + 1) * items.length) / count)
    )
  );
}

interface Run {
  /** The line everyone hangs on; unset for someone who cannot stack. */
  readonly key: string | undefined;
  readonly branch: string;
  readonly ids: readonly PersonId[];
}

/** Neighbours who hang on the same line, at most `stackSize` together. */
function createRuns(
  row: FamilyTree['rows'][number],
  stackKeys: ReadonlyMap<PersonId, string>,
  stackSize: number
): readonly Run[] {
  const runs: { key: string | undefined; branch: string; ids: PersonId[] }[] =
    [];
  for (const { person, branch } of row) {
    const key = stackKeys.get(person.id);
    const last = runs.at(-1);
    if (last && key !== undefined && last.key === key) last.ids.push(person.id);
    else runs.push({ key, branch, ids: [person.id] });
  }
  return runs.flatMap(run =>
    splitEvenly(run.ids, stackSize).map(ids => ({ ...run, ids }))
  );
}

function mergeRuns(
  runs: readonly Run[],
  stackSize: number
): readonly (readonly Run[])[] {
  const merged: Run[][] = [];
  for (const run of runs) {
    const last = merged.at(-1);
    const size = [...(last ?? []), run].flatMap(({ ids }) => ids).length;
    const canJoin =
      run.key !== undefined &&
      size <= stackSize &&
      last?.every(
        ({ key, branch }) =>
          key !== undefined && key !== run.key && branch === run.branch
      );
    if (last && canJoin) last.push(run);
    else merged.push([run]);
  }
  return merged;
}

export interface Stacking {
  /** The most cards that can stand on top of each other. */
  readonly tallest: number;
  readonly columnCount: number;
}

/** What stacking everyone who can stack would lead to. */
export function measureStacking(
  tree: FamilyTree,
  connections: readonly Connection[],
  isMerged: boolean
): Stacking {
  const stackKeys = findStackKeys(connections, tree.centerId);
  const columns = tree.rows.flatMap(row => {
    const runs = createRuns(row, stackKeys, Infinity);
    return isMerged ? mergeRuns(runs, Infinity) : runs.map(run => [run]);
  });
  const sizes = columns.map(runs => runs.flatMap(({ ids }) => ids).length);
  return { tallest: Math.max(...sizes), columnCount: columns.length };
}

export function createColumns({
  tree,
  connections,
  widthOf,
  scale,
  stackSize,
  isMerged = false,
}: ColumnOptions): readonly (readonly Column[])[] {
  const stackKeys = findStackKeys(connections, tree.centerId);
  return tree.rows.map(row => {
    const runs = createRuns(row, stackKeys, stackSize);
    const groups = isMerged
      ? mergeRuns(runs, stackSize)
      : runs.map(run => [run]);
    return groups.map((group): Column => {
      // The line of the leftmost parents runs outside and reaches lowest, so
      // the lines of one column never cross.
      const stacks = group
        .map(({ ids }, index) => ({
          personIds: ids,
          lineX: index * scale.lineSpacing,
        }))
        .toReversed();
      const personIds = stacks.flatMap(stack => stack.personIds);
      const inset =
        personIds.length > 1
          ? (stacks[0]?.lineX ?? 0) + scale.cardGap * 0.7
          : 0;
      return {
        personIds,
        stacks,
        branch: group[0]?.branch ?? '',
        width: Math.max(...personIds.map(widthOf)) + inset,
        inset,
      };
    });
  });
}

/**
 * The positions closest to the wanted ones that keep every column at least its
 * offset apart from the one before (isotonic regression).
 */
function separate(
  wanted: readonly number[],
  offsets: readonly number[]
): readonly number[] {
  const blocks: { sum: number; count: number }[] = [];
  wanted.forEach((value, index) => {
    let block = { sum: value - (offsets[index] ?? 0), count: 1 };
    for (
      let last = blocks.at(-1);
      last && last.sum / last.count > block.sum / block.count;
      last = blocks.at(-1)
    ) {
      block = { sum: last.sum + block.sum, count: last.count + block.count };
      blocks.pop();
    }
    blocks.push(block);
  });
  return blocks
    .flatMap(({ sum, count }) => Array<number>(count).fill(sum / count))
    .map((value, index) => value + (offsets[index] ?? 0));
}

/** Neighbouring columns that move together. */
interface Block {
  readonly columns: readonly Column[];
  /** Left edges, measured from the left edge of the block. */
  readonly offsets: readonly number[];
  readonly width: number;
  x: number;
}

interface Place {
  readonly block: Block;
  readonly column: Column;
  readonly offset: number;
}

const MAX_SWEEPS = 60;
/** In points: smaller moves are invisible, so the search can stop. */
const SETTLED = 0.01;
const PACKING_WEIGHT = 0.1;

/**
 * Only branches, and partners who both have parents above them, may drift apart.
 * Everyone else keeps the same distance, which looks calmer than perfect centring.
 */
function createBlocks(
  rows: readonly (readonly Column[])[],
  connections: readonly Connection[],
  scale: Scale
): readonly (readonly Block[])[] {
  const hasParents = new Set(
    connections
      .filter(({ kind }) => kind === 'parent')
      .flatMap(({ targets }) => targets)
  );
  const couples = new Set(
    connections
      .filter(({ route }) => route === 'row')
      .map(({ sources }) => sources.flat().join(' '))
  );
  const canPart = (left: Column, right: Column) => {
    if (left.branch !== right.branch) return true;
    const people = [...left.personIds, ...right.personIds];
    return (
      couples.has(people.join(' ')) && people.every(id => hasParents.has(id))
    );
  };
  return rows.map(columns => {
    const groups: Column[][] = [];
    columns.forEach((column, index) => {
      const previous = columns[index - 1];
      const group = groups.at(-1);
      if (previous && group && !canPart(previous, column)) group.push(column);
      else groups.push([column]);
    });
    return groups.map(group => {
      let width = 0;
      const offsets = group.map((column, index) => {
        const offset = width + (index > 0 ? scale.cardGap : 0);
        width = offset + column.width;
        return offset;
      });
      return { columns: group, offsets, width, x: 0 };
    });
  });
}

/** Where every block of a row starts when they stand as close as allowed. */
function packBlocks(blocks: readonly Block[], scale: Scale): readonly number[] {
  let x = 0;
  return blocks.map((block, index) => {
    const previous = blocks[index - 1];
    if (previous) {
      const isSameBranch =
        previous.columns.at(-1)?.branch === block.columns[0]?.branch;
      x += previous.width + (isSameBranch ? scale.cardGap : scale.blockGap);
    }
    return x;
  });
}

function widthOfRow(
  blocks: readonly Block[],
  starts: readonly number[]
): number {
  return (starts.at(-1) ?? 0) + (blocks.at(-1)?.width ?? 0);
}

/** The least room a row needs, however it is placed. */
export function measureRows(
  rows: readonly (readonly Column[])[],
  scale: Scale
): number {
  return Math.max(
    ...rows.map(columns =>
      columns.reduce((width, column, index) => {
        const previous = columns[index - 1];
        if (!previous) return column.width;
        const isSameBranch = previous.branch === column.branch;
        return (
          width + column.width + (isSameBranch ? scale.cardGap : scale.blockGap)
        );
      }, 0)
    )
  );
}

function middle(values: readonly number[]): number {
  return (Math.min(...values) + Math.max(...values)) / 2;
}

export interface Placement {
  readonly rows: readonly (readonly PlacedColumn[])[];
  /** How wide the tree is when nothing limits it. */
  readonly naturalWidth: number;
}

/**
 * Centres parents over their children while keeping every row close together.
 * Rows that would stick out of `maxWidth` move inwards.
 */
export function placeColumns(
  rows: readonly (readonly Column[])[],
  connections: readonly Connection[],
  { scale, maxWidth }: { readonly scale: Scale; readonly maxWidth: number }
): Placement {
  const blockRows = createBlocks(rows, connections, scale);
  const packed = blockRows.map(blocks => packBlocks(blocks, scale));
  blockRows.forEach((blocks, row) => {
    const starts = packed[row] ?? [];
    const width = widthOfRow(blocks, starts);
    blocks.forEach((block, index) => {
      block.x = (starts[index] ?? 0) - width / 2;
    });
  });

  const places = new Map<PersonId, Place>(
    blockRows.flat().flatMap(block =>
      block.columns.flatMap((column, index) => {
        const place = { block, column, offset: block.offsets[index] ?? 0 };
        return column.personIds.map(id => [id, place] as const);
      })
    )
  );
  const leftOf = ({ block, offset }: Place) => block.x + offset;
  const rightOf = (place: Place) => leftOf(place) + place.column.width;
  const centerOf = (place: Place) => (leftOf(place) + rightOf(place)) / 2;

  const joints = connections
    .filter(({ kind }) => kind === 'parent')
    .map(({ sources, targets }) => {
      const upper = sources.map(source =>
        source.flatMap(id => places.get(id) ?? [])
      );
      const lower = targets.flatMap(id => places.get(id) ?? []);
      return {
        upper: new Set(upper.flat().map(({ block }) => block)),
        lower: new Set(lower.map(({ block }) => block)),
        /** How far the children are to the right of their parents. */
        distance: () =>
          middle(lower.map(centerOf)) -
          middle(
            upper.flatMap(([first, second]) => {
              if (!first) return [];
              return second
                ? [(rightOf(first) + leftOf(second)) / 2]
                : [centerOf(first)];
            })
          ),
      };
    });

  const jointsOf = new Map(
    blockRows
      .flat()
      .map(block => [
        block,
        joints.filter(
          ({ upper, lower }) => upper.has(block) || lower.has(block)
        ),
      ])
  );

  let limits = { left: -Infinity, right: Infinity };

  /** Moves the blocks of a row and returns the longest move. */
  function settle(blocks: readonly Block[], starts: readonly number[]): number {
    const wanted = blocks.map((block, index) => {
      let sum = 0;
      let weight = 0;
      for (const { upper, distance } of jointsOf.get(block) ?? []) {
        sum += upper.has(block) ? distance() : -distance();
        weight += 1;
      }
      for (const neighbour of [index - 1, index + 1]) {
        const other = blocks[neighbour];
        if (!other) continue;
        const gap = (starts[index] ?? 0) - (starts[neighbour] ?? 0);
        sum += PACKING_WEIGHT * (other.x + gap - block.x);
        weight += PACKING_WEIGHT;
      }
      return weight === 0 ? block.x : block.x + sum / weight;
    });
    let longest = 0;
    const rightmost = limits.right - widthOfRow(blocks, starts);
    separate(wanted, starts).forEach((wantedX, index) => {
      const block = blocks[index];
      if (!block) return;
      const start = starts[index] ?? 0;
      const x =
        start + Math.max(limits.left, Math.min(rightmost, wantedX - start));
      longest = Math.max(longest, Math.abs(x - block.x));
      block.x = x;
    });
    return longest;
  }

  const downwards = blockRows.map((blocks, row) => ({
    blocks,
    starts: packed[row] ?? [],
  }));
  const upThenDown = [...downwards.toReversed(), ...downwards];
  function sweepUntilSettled(): void {
    for (let sweep = 0; sweep < MAX_SWEEPS; sweep += 1) {
      const moves = upThenDown.map(({ blocks, starts }) =>
        settle(blocks, starts)
      );
      if (Math.max(...moves) < SETTLED) break;
    }
  }

  sweepUntilSettled();
  const everyBlock = blockRows.flat();
  const left = Math.min(...everyBlock.map(({ x }) => x));
  const right = Math.max(...everyBlock.map(({ x, width }) => x + width));
  const naturalWidth = right - left;
  if (naturalWidth > maxWidth) {
    const center = (left + right) / 2;
    limits = { left: center - maxWidth / 2, right: center + maxWidth / 2 };
    sweepUntilSettled();
  }

  const placed = blockRows.map(blocks =>
    blocks.flatMap(({ columns, offsets, x }) =>
      columns.map((column, index) => ({
        ...column,
        x: x + (offsets[index] ?? 0),
      }))
    )
  );
  return { rows: placed, naturalWidth };
}
