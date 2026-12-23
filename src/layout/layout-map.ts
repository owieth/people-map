import { compareByOrder, createFamilyIndex, type Person } from '@/model';
import { createCard, moveCard } from './card';
import {
  type ClusterContent,
  createClusterBlock,
  moveClusterBlock,
} from './cluster';
import { connectFamily } from './connections';
import { createFamilyTree } from './family-tree';
import { moveRect, moveSegment, unionRects } from './geometry';
import { createPage } from './page-size';
import { createScale, enlargeCard } from './scale';
import { layoutTree } from './tree-layout';
import type { LayoutMap } from './types';

const NAME_SIZE = 9;
const MAX_STACK_SIZE = 4;

export const layoutMap: LayoutMap = ({
  document,
  labels,
  measurer,
  page: settings = document.page,
}) => {
  const page = createPage(settings.paper, settings.orientation);
  const family = createFamilyIndex(document);
  const tree = createFamilyTree(document, family);
  const scale = createScale(NAME_SIZE);
  const visibleDetails = new Set(settings.visibleDetails);

  const createPersonCard = (person: Person) => {
    const isCenter = person.id === document.centerPersonId;
    return createCard(
      {
        person,
        relationship: labels.get(person.id),
        isCenter,
        visibleDetails,
      },
      { scale: isCenter ? enlargeCard(scale) : scale, measurer }
    );
  };

  const treePeople = tree.rows.flat().map(({ person }) => person);
  const connections = connectFamily(document, family, tree);
  const cards = new Map(
    document.people.map(person => [person.id, createPersonCard(person)])
  );
  const cardsOf = (people: readonly Person[]) =>
    people.flatMap(({ id }) => cards.get(id) ?? []);
  const layoutTreeWith = (stackSize: number) =>
    layoutTree({ tree, connections, cards, scale, stackSize });
  let treeLayout = layoutTreeWith(1);
  for (let stackSize = 2; stackSize <= MAX_STACK_SIZE; stackSize += 1) {
    if (treeLayout.bounds.width <= page.width - 2 * page.margin) break;
    treeLayout = layoutTreeWith(stackSize);
  }

  const placed = new Set([...treePeople, ...tree.moreFamily]);
  const others = document.people
    .filter(person => !placed.has(person))
    .sort(compareByOrder);
  const contents: readonly ClusterContent[] = [
    {
      id: 'more-family',
      kind: 'more-family' as const,
      name: 'More family',
      cards: cardsOf(tree.moreFamily),
    },
    {
      id: 'others',
      kind: 'others' as const,
      name: 'Others',
      cards: cardsOf(others),
    },
  ].filter(({ cards }) => cards.length > 0);

  const treeCenter = treeLayout.bounds.x + treeLayout.bounds.width / 2;
  let y = treeLayout.bounds.y + treeLayout.bounds.height + scale.blockGap;
  const blocks = contents.map(content => {
    const columns = Math.min(
      content.cards.length,
      Math.max(
        2,
        Math.floor(treeLayout.bounds.width / (scale.cardWidth + scale.cardGap))
      )
    );
    const block = createClusterBlock(content, { columns, scale, measurer });
    const { width, height } = block.cluster.rect;
    const moved = moveClusterBlock(block, { x: treeCenter - width / 2, y });
    y += height + scale.blockGap;
    return moved;
  });

  const drawing = unionRects([
    treeLayout.bounds,
    ...blocks.map(({ cluster }) => cluster.rect),
  ]);
  const by = {
    x: (page.width - drawing.width) / 2 - drawing.x,
    y: (page.height - drawing.height) / 2 - drawing.y,
  };
  const fits =
    drawing.width <= page.width - 2 * page.margin &&
    drawing.height <= page.height - 2 * page.margin;
  const placedBlocks = blocks.map(block => moveClusterBlock(block, by));
  return {
    page,
    bounds: moveRect(drawing, by),
    smallestNameSize: scale.nameSize,
    cards: [
      ...treeLayout.cards.map(card => moveCard(card, by)),
      ...placedBlocks.flatMap(({ cards }) => cards),
    ],
    connectors: treeLayout.connectors.map(connector => ({
      ...connector,
      segments: connector.segments.map(segment => moveSegment(segment, by)),
    })),
    clusters: placedBlocks.map(({ cluster }) => cluster),
    warnings: fits
      ? []
      : [
          {
            code: 'does-not-fit',
            suggestions: settings.paper === 'a4' ? ['use-a3'] : [],
          },
        ],
  };
};
