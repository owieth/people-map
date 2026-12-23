import type { GroupId } from '@/model';
import { moveCard, setCardHeight } from './card';
import { moveRect } from './geometry';
import type { Scale } from './scale';
import type {
  CardLayout,
  ClusterLayout,
  Point,
  TextMeasurer,
  TextStyle,
} from './types';
import { wrapText } from './wrap-text';

const TITLE_LINE_HEIGHT = 1.3;
/** Compared with the names on the cards. */
const TITLE_SIZE = 1.1;
const SMALLEST_TITLE_SIZE = 0.95;
/** A long title may widen a cluster to this many cards. */
const MAX_TITLE_WIDTH = 1.6;

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** A cluster before it has a shape or a place. */
export interface ClusterContent {
  readonly id: string;
  readonly kind: ClusterLayout['kind'];
  readonly groupId?: GroupId;
  readonly name: string;
  /** At the origin, in reading order. */
  readonly cards: readonly CardLayout[];
}

export interface ClusterBlock {
  readonly cluster: ClusterLayout;
  readonly cards: readonly CardLayout[];
}

interface GridOptions {
  readonly columns: number;
  readonly scale: Scale;
  readonly measurer: TextMeasurer;
}

function chunk<T>(
  items: readonly T[],
  size: number
): readonly (readonly T[])[] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size)
  );
}

interface Grid {
  /** The width of the widest card. */
  readonly columnWidth: number;
  readonly width: number;
  readonly height: number;
  readonly padding: number;
  readonly titleStyle: TextStyle;
  readonly rows: readonly {
    readonly cards: readonly CardLayout[];
    readonly top: number;
    readonly height: number;
  }[];
}

function createGrid(
  { cards, name }: ClusterContent,
  { columns, scale, measurer }: GridOptions
): Grid {
  const { cardGap, cardWidth, nameSize } = scale;
  const padding = cardGap * 0.7;
  const titleSize = nameSize * TITLE_SIZE;
  const titleStyle: TextStyle = {
    family: 'serif',
    weight: 600,
    size: titleSize,
  };
  const smallestTitle = { ...titleStyle, size: nameSize * SMALLEST_TITLE_SIZE };
  const titleWidth = measurer.width(name, smallestTitle) + 0.01;
  const columnWidth = Math.max(...cards.map(card => card.rect.width));
  let y = padding * 0.8 + titleSize * TITLE_LINE_HEIGHT + padding * 0.6;
  const rows = chunk(cards, columns).map(row => {
    const height = Math.max(...row.map(card => card.rect.height));
    const top = y;
    y += height + cardGap * 0.7;
    return { cards: row, top, height };
  });
  return {
    columnWidth,
    width:
      Math.max(
        columns * columnWidth + (columns - 1) * cardGap,
        Math.min(titleWidth, cardWidth * MAX_TITLE_WIDTH)
      ) +
      2 * padding,
    height: y - cardGap * 0.7 + padding,
    padding,
    titleStyle,
    rows,
  };
}

/** The space a cluster needs, without drawing it. */
export function measureCluster(
  content: ClusterContent,
  options: GridOptions
): Size {
  const { width, height } = createGrid(content, options);
  return { width, height };
}

/**
 * Draws a cluster as a titled grid with its top left corner at the origin. It
 * fills `size`, which must be at least what `measureCluster` asks for.
 */
export function createClusterBlock(
  content: ClusterContent,
  { size, ...options }: GridOptions & { readonly size: Size }
): ClusterBlock {
  const { measurer, scale } = options;
  const { cardGap, nameSize } = scale;
  const {
    columnWidth,
    padding,
    titleStyle: wantedStyle,
    rows,
  } = createGrid(content, options);
  const { width, height } = size;
  const maxWidth = width - 2 * padding;
  const titleStyle = {
    ...wantedStyle,
    size: Math.max(
      nameSize * SMALLEST_TITLE_SIZE,
      wantedStyle.size *
        Math.min(1, maxWidth / measurer.width(content.name, wantedStyle))
    ),
  };
  const [title = ''] = wrapText(content.name, {
    style: titleStyle,
    maxWidth: maxWidth + 0.01,
    maxLines: 1,
    measurer,
  });
  return {
    cards: rows.flatMap(row => {
      const rowWidth =
        row.cards.length * columnWidth + (row.cards.length - 1) * cardGap;
      return row.cards.map((card, index) =>
        moveCard(setCardHeight(card, row.height), {
          x:
            (width - rowWidth) / 2 +
            index * (columnWidth + cardGap) +
            (columnWidth - card.rect.width) / 2,
          y: row.top,
        })
      );
    }),
    cluster: {
      id: content.id,
      kind: content.kind,
      ...(content.groupId === undefined ? {} : { groupId: content.groupId }),
      name: content.name,
      rect: { x: 0, y: 0, width, height },
      title: {
        role: 'cluster-title',
        text: title,
        x: width / 2,
        baseline: padding * 0.8 + titleStyle.size,
        anchor: 'middle',
        style: titleStyle,
      },
      personIds: content.cards.map(card => card.personId),
    },
  };
}

export function moveClusterBlock(
  { cluster, cards }: ClusterBlock,
  by: Point
): ClusterBlock {
  const { title } = cluster;
  return {
    cards: cards.map(card => moveCard(card, by)),
    cluster: {
      ...cluster,
      rect: moveRect(cluster.rect, by),
      title: { ...title, x: title.x + by.x, baseline: title.baseline + by.y },
    },
  };
}
