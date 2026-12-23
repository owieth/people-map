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

interface ClusterOptions {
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

/** Draws a cluster as a titled grid with its top left corner at the origin. */
export function createClusterBlock(
  content: ClusterContent,
  { columns, scale, measurer }: ClusterOptions
): ClusterBlock {
  const { cardGap, cardWidth } = scale;
  const padding = cardGap * 0.7;
  const titleStyle: TextStyle = {
    family: 'serif',
    weight: 600,
    size: scale.nameSize * 1.1,
  };
  const innerWidth = columns * cardWidth + (columns - 1) * cardGap;
  const width = innerWidth + 2 * padding;
  const [title = ''] = wrapText(content.name, {
    style: titleStyle,
    maxWidth: innerWidth,
    maxLines: 1,
    measurer,
  });

  let y = padding * 0.8 + titleStyle.size * TITLE_LINE_HEIGHT + padding * 0.6;
  const cards = chunk(content.cards, columns).flatMap(row => {
    const top = y;
    const height = Math.max(...row.map(card => card.rect.height));
    const rowWidth = row.length * cardWidth + (row.length - 1) * cardGap;
    y += height + cardGap * 0.7;
    return row.map((card, index) =>
      moveCard(setCardHeight(card, height), {
        x: (width - rowWidth) / 2 + index * (cardWidth + cardGap),
        y: top,
      })
    );
  });

  return {
    cards,
    cluster: {
      id: content.id,
      kind: content.kind,
      ...(content.groupId === undefined ? {} : { groupId: content.groupId }),
      name: content.name,
      rect: { x: 0, y: 0, width, height: y - cardGap * 0.7 + padding },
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
