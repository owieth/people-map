import type { PersonId } from '@/model';
import { moveCard, setCardHeight } from './card';
import type { Connection, Source } from './connections';
import type { FamilyTree } from './family-tree';
import { bottom, right, segmentRect, unionRects } from './geometry';
import { assignTracks } from './line-tracks';
import type { Scale } from './scale';
import {
  createColumns,
  isStack,
  measureRows,
  placeColumns,
  type PlacedColumn,
} from './tree-columns';
import type {
  CardLayout,
  ConnectorLayout,
  Point,
  Rect,
  Segment,
} from './types';

export interface TreeLayout {
  /** Row by row, from left to right. */
  readonly cards: readonly CardLayout[];
  readonly connectors: readonly ConnectorLayout[];
  readonly bounds: Rect;
  /** How wide the tree is when nothing limits it. */
  readonly naturalWidth: number;
}

interface TreeLayoutOptions {
  readonly tree: FamilyTree;
  readonly connections: readonly Connection[];
  /** Everyone on the map, at the origin; the centre card is larger than all others. */
  readonly cards: ReadonlyMap<PersonId, CardLayout>;
  readonly scale: Scale;
  readonly stackSize?: number;
  /** Whether siblings with different parents may share a column. */
  readonly isMerged?: boolean;
  readonly maxWidth?: number;
}

/** A vertical line end in a gap. The line of a stack cannot move sideways. */
interface Pin {
  readonly connectionId: string;
  readonly side: 'above' | 'below';
  readonly end: string;
  readonly home: number;
  /** How far the pin can move from home and still touch its card. */
  readonly reach: number;
  x: number;
}

interface Columns {
  readonly at: ReadonlyMap<PersonId, PlacedColumn>;
  readonly centerOf: (id: PersonId) => number;
}

/** The lines between two rows, once they have a height. */
interface Gap {
  readonly lines: readonly Connection[];
  readonly pinsOf: (id: string, side: Pin['side']) => readonly Pin[];
  readonly trackOf: (id: string) => number | undefined;
  readonly firstTrack: number;
}

function endKey(source: Source): string {
  return source.join('+');
}

function findTargetColumns(
  targets: readonly PersonId[],
  at: Columns['at']
): readonly PlacedColumn[] {
  return [...new Set(targets.flatMap(person => at.get(person) ?? []))];
}

/** The part of a column that hangs on the line to these people. */
function findStack(
  { stacks }: PlacedColumn,
  targets: readonly PersonId[]
): Pick<PlacedColumn['stacks'][number], 'personIds' | 'lineX'> {
  const hanging = new Set(targets);
  return (
    stacks.find(({ personIds }) => personIds.some(id => hanging.has(id))) ?? {
      personIds: [],
      lineX: 0,
    }
  );
}

function createPins(
  connections: readonly Connection[],
  { at, centerOf }: Columns,
  scale: Scale
): readonly Pin[] {
  const pins = connections.flatMap(({ id, sources, targets }): Pin[] => {
    const create = (
      side: Pin['side'],
      end: string,
      home: number,
      reach: number
    ): Pin => ({ connectionId: id, side, end, home, reach, x: home });
    const reachOf = (column: PlacedColumn) =>
      (column.width - column.inset) * 0.35;

    const above = sources.flatMap(source => {
      const [first, second] = source.map(person => at.get(person));
      if (!first) return [];
      const space = second ? second.x - first.x - first.width : 0;
      const home = second ? second.x - space / 2 : first.x + first.width / 2;
      const reach = second ? space * 0.35 : reachOf(first);
      return [create('above', endKey(source), home, reach)];
    });
    const below = findTargetColumns(targets, at).map(column => {
      const end = column.personIds.join('+');
      return isStack(column)
        ? create('below', end, column.x + findStack(column, targets).lineX, 0)
        : create('below', end, centerOf(end), reachOf(column));
    });
    return [...above, ...below];
  });

  spreadSharedPins(pins, scale);
  straighten(pins, scale);
  keepApart(pins, scale);
  return pins;
}

function ownPins(pins: readonly Pin[], pin: Pin): readonly Pin[] {
  return pins.filter(other => other.connectionId === pin.connectionId);
}

/** Several lines on one edge of a card sit side by side, towards their other end. */
function spreadSharedPins(pins: readonly Pin[], scale: Scale): void {
  const byEdge = Map.groupBy(
    pins.filter(pin => pin.reach > 0),
    pin => `${pin.side} ${pin.end}`
  );
  const directionOf = (pin: Pin) => {
    const others = ownPins(pins, pin).filter(other => other !== pin);
    const sum = others.reduce((total, other) => total + other.home, 0);
    return others.length === 0 ? pin.home : sum / others.length;
  };
  for (const shared of byEdge.values()) {
    if (shared.length < 2) continue;
    const reach = shared[0]?.reach ?? 0;
    const step = Math.min(
      scale.lineSpacing * 2,
      (2 * reach) / (shared.length - 1)
    );
    shared
      .map(pin => ({ pin, direction: directionOf(pin) }))
      .sort((a, b) => a.direction - b.direction)
      .forEach(({ pin }, index) => {
        pin.x = pin.home + (index - (shared.length - 1) / 2) * step;
      });
  }
}

/** Removes small jogs by moving a line end along the edge of its card. */
function straighten(pins: readonly Pin[], scale: Scale): void {
  for (const pin of pins) {
    if (pin.reach === 0) continue;
    const opposite = ownPins(pins, pin)
      .filter(other => other.side !== pin.side)
      .filter(other => Math.abs(other.x - pin.x) <= scale.nameSize * 2)
      .filter(other => Math.abs(other.x - pin.home) <= pin.reach)
      .sort((a, b) => Math.abs(a.x - pin.x) - Math.abs(b.x - pin.x))[0];
    if (opposite) pin.x = opposite.x;
  }
}

/** Two connectors must never run on top of each other. */
function keepApart(pins: readonly Pin[], scale: Scale): void {
  const settled: Pin[] = [];
  // Those with the least room to move choose first.
  for (const pin of pins.toSorted((a, b) => a.reach - b.reach)) {
    const others = settled.filter(
      other => other.connectionId !== pin.connectionId
    );
    const wanted = scale.lineSpacing * 0.7;
    // On a crowded edge, lines may come closer to each other than usual.
    const free = [wanted, wanted / 2, wanted / 3, wanted / 6]
      .map(distance => findFreePlace(pin, others, distance))
      .find(x => x !== undefined);
    if (free !== undefined) pin.x = free;
    settled.push(pin);
  }
}

/** The free place closest to where the pin is now. */
function findFreePlace(
  pin: Pin,
  others: readonly Pin[],
  distance: number
): number | undefined {
  const rounding = 0.001;
  return [pin.x, ...others.flatMap(({ x }) => [x - distance, x + distance])]
    .filter(x => Math.abs(x - pin.home) <= pin.reach + rounding)
    .filter(x =>
      others.every(other => Math.abs(other.x - x) >= distance - rounding)
    )
    .sort((a, b) => Math.abs(a - pin.x) - Math.abs(b - pin.x))[0];
}

/** Every card of a row gets the height of the highest; the centre card stands out. */
function alignHeights(
  rows: readonly (readonly PlacedColumn[])[],
  cards: ReadonlyMap<PersonId, CardLayout>
): ReadonlyMap<PersonId, CardLayout> {
  const heights = rows.map(columns =>
    Math.max(
      0,
      ...columns
        .flatMap(({ personIds }) => personIds)
        .flatMap(id => cards.get(id) ?? [])
        .filter(card => !card.isCenter)
        .map(card => card.rect.height)
    )
  );
  const highest = Math.max(
    0,
    ...[...cards.values()]
      .filter(card => !card.isCenter)
      .map(card => card.rect.height)
  );
  return new Map(
    rows.flatMap((columns, row) =>
      columns
        .flatMap(({ personIds }) => personIds)
        .flatMap(id => cards.get(id) ?? [])
        .map(card => {
          const height = card.isCenter
            ? Math.max(card.rect.height, highest * 1.08)
            : (heights[row] ?? card.rect.height);
          return [card.personId, setCardHeight(card, height)] as const;
        })
    )
  );
}

/** Draws the tree, or nothing when it cannot be as narrow as `maxWidth`. */
export function layoutTree({
  tree,
  connections,
  cards: naturalCards,
  scale,
  stackSize = 1,
  isMerged = false,
  maxWidth = Infinity,
}: TreeLayoutOptions): TreeLayout | undefined {
  const columns = createColumns({
    tree,
    connections,
    scale,
    stackSize,
    isMerged,
    widthOf: id => naturalCards.get(id)?.rect.width ?? 0,
  });
  if (measureRows(columns, scale) > maxWidth) return undefined;
  const { rows, naturalWidth } = placeColumns(columns, connections, {
    scale,
    maxWidth,
  });
  const sizedCards = alignHeights(rows, naturalCards);
  const at = new Map(
    rows
      .flat()
      .flatMap(column => column.personIds.map(id => [id, column] as const))
  );
  const centerOf = (id: PersonId) => {
    const column = at.get(id);
    return column
      ? column.x + column.inset + (column.width - column.inset) / 2
      : 0;
  };

  const heightOf = (column: PlacedColumn) =>
    column.personIds.reduce(
      (sum, id) => sum + (sizedCards.get(id)?.rect.height ?? 0),
      (column.personIds.length - 1) * scale.cardGap * 0.7
    );

  const gaps: Gap[] = [];
  const placedCards = new Map<PersonId, CardLayout>();
  const segments = new Map<string, Segment[]>();
  const rowCenters: number[] = [];
  let y = 0;

  function draw(id: string, from: Point, to: Point): void {
    if (from.x === to.x && from.y === to.y) return;
    segments.set(id, [...(segments.get(id) ?? []), { from, to }]);
  }

  function placeRow(columns: readonly PlacedColumn[], row: number): void {
    const height = Math.max(...columns.map(heightOf));
    rowCenters[row] = y + height / 2;
    for (const column of columns) {
      let top = y + (height - heightOf(column)) / 2;
      for (const id of column.personIds) {
        const card = sizedCards.get(id);
        if (!card) continue;
        const x = column.x + column.inset;
        placedCards.set(id, moveCard(card, { x, y: top }));
        top += card.rect.height + scale.cardGap * 0.7;
      }
    }
    y += height;
  }

  /** Below the row above, down to where the next row starts. */
  function routeGap(row: number): void {
    const lines = connections.filter(
      connection => connection.route === 'gap' && connection.row === row
    );
    const hasRowAbove = (rows[row - 1] ?? []).length > 0;
    const hasRowBelow = (rows[row] ?? []).length > 0;
    if (lines.length === 0) {
      if (hasRowAbove && hasRowBelow) y += 2 * scale.lineClearance;
      return;
    }
    const pins = createPins(lines, { at, centerOf }, scale);
    const pinsOf = (id: string, side: Pin['side']) =>
      pins.filter(pin => pin.connectionId === id && pin.side === side);
    const { tracks, count } = assignTracks(
      lines.map(({ id }) => ({
        id,
        above: pinsOf(id, 'above').map(pin => pin.x),
        below: pinsOf(id, 'below').map(pin => pin.x),
      })),
      scale.lineSpacing
    );
    if (hasRowAbove) y += scale.lineClearance;
    const firstTrack = y;
    y += Math.max(0, count - 1) * scale.lineSpacing;
    if (hasRowBelow) y += scale.lineClearance;
    gaps.push({ lines, pinsOf, trackOf: id => tracks.get(id), firstTrack });
  }

  function drawGap({ lines, pinsOf, trackOf, firstTrack }: Gap): void {
    for (const { id, sources, targets, row } of lines) {
      const above = pinsOf(id, 'above');
      const below = pinsOf(id, 'below');
      const trackY = firstTrack + (trackOf(id) ?? 0) * scale.lineSpacing;
      const xs = [...above, ...below].map(pin => pin.x);
      draw(
        id,
        { x: Math.min(...xs), y: trackY },
        { x: Math.max(...xs), y: trackY }
      );
      for (const pin of above) {
        const source = sources.find(option => endKey(option) === pin.end);
        const card = placedCards.get(source?.[0] ?? '');
        if (!source || !card) continue;
        const from =
          source.length === 2 ? (rowCenters[row - 1] ?? 0) : bottom(card.rect);
        draw(id, { x: pin.x, y: from }, { x: pin.x, y: trackY });
      }
      for (const column of findTargetColumns(targets, at)) {
        const pin = below.find(({ end }) => end === column.personIds.join('+'));
        const stack = findStack(column, targets).personIds.flatMap(
          person => placedCards.get(person)?.rect ?? []
        );
        const [first, last] = [stack[0], stack.at(-1)];
        if (!pin || !first || !last) continue;
        if (!isStack(column)) {
          draw(id, { x: pin.x, y: trackY }, { x: pin.x, y: first.y });
          continue;
        }
        const middleOf = (rect: Rect) => rect.y + rect.height / 2;
        const isJoined = xs.length > 1;
        draw(
          id,
          { x: pin.x, y: isJoined ? trackY : middleOf(first) },
          { x: pin.x, y: middleOf(last) }
        );
        for (const rect of stack) {
          const middle = middleOf(rect);
          draw(id, { x: pin.x, y: middle }, { x: rect.x, y: middle });
        }
      }
    }
  }

  for (let row = 0; row <= rows.length; row += 1) {
    routeGap(row);
    const columns = rows[row];
    if (columns?.length) placeRow(columns, row);
  }
  gaps.forEach(drawGap);
  for (const { id, route, row, sources } of connections) {
    const [leftCard, rightCard] = sources
      .flat()
      .map(person => placedCards.get(person));
    if (route !== 'row' || !leftCard || !rightCard) continue;
    const middle = rowCenters[row] ?? 0;
    draw(
      id,
      { x: right(leftCard.rect), y: middle },
      { x: rightCard.rect.x, y: middle }
    );
  }

  const connectors = connections.map(
    ({ id, kind, linkIds, stroke }): ConnectorLayout => ({
      id,
      kind,
      linkIds,
      stroke,
      segments: segments.get(id) ?? [],
    })
  );
  const cards = [...placedCards.values()];
  return {
    cards,
    connectors,
    naturalWidth,
    bounds: unionRects([
      ...cards.map(card => card.rect),
      ...connectors.flatMap(connector => connector.segments.map(segmentRect)),
    ]),
  };
}
