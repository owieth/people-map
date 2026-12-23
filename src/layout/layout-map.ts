import type { PageSettings } from '@/model';
import { moveCard, showsFullName } from './card';
import { moveClusterBlock } from './cluster';
import { createFitter, type Fit } from './fit';
import { moveSegment } from './geometry';
import type {
  CardLayout,
  FitSuggestion,
  LayoutMap,
  LayoutWarning,
} from './types';

/** A page that is too small would need cut names, too. */
function countCutNames({ excess, drawing }: Fit): number {
  if (excess > 1) return Infinity;
  const { tree, arrangement } = drawing;
  return [
    ...tree.cards,
    ...arrangement.blocks.flatMap(({ cards }) => cards),
  ].filter(card => !showsFullName(card)).length;
}

/** Suggests only what a trial shows to help, most useful first. */
function listWarnings(
  current: Fit,
  settings: PageSettings,
  fit: (settings: PageSettings) => Fit
): readonly LayoutWarning[] {
  const { excess } = current;
  const { dropped } = current.step;
  if (excess === 1 && dropped.length === 0 && countCutNames(current) === 0) {
    return [];
  }

  const pages: { suggestion: FitSuggestion; result: Fit }[] = [];
  if (settings.paper === 'a4') {
    pages.push({
      suggestion: 'use-a3',
      result: fit({ ...settings, paper: 'a3' }),
    });
  }
  const other = settings.orientation === 'portrait' ? 'landscape' : 'portrait';
  const turn = `use-${other}` as const;
  pages.push({
    suggestion: turn,
    result: fit({ ...settings, orientation: other }),
  });
  /** `measure` says how much is wrong; `solved` is its value without a problem. */
  const listPages = (measure: (fit: Fit) => number, solved: number) => {
    const helpful = pages
      .filter(({ result }) => measure(result) < measure(current))
      .map(({ suggestion, result }) => ({
        suggestion,
        isEnough: measure(result) === solved,
      }));
    // Turning the page is easier than finding larger paper, if it is enough.
    return helpful
      .toSorted(
        (a, b) =>
          Number(b.suggestion === turn && b.isEnough) -
          Number(a.suggestion === turn && a.isEnough)
      )
      .map(({ suggestion }) => suggestion);
  };

  const warnings: LayoutWarning[] = [];
  if (excess > 1) {
    warnings.push({
      code: 'does-not-fit',
      suggestions: listPages(result => result.excess, 1),
    });
  }
  if (excess === 1 && countCutNames(current) > 0) {
    warnings.push({
      code: 'names-cut',
      suggestions: listPages(countCutNames, 0),
    });
  }
  if (dropped.length > 0) {
    const withoutTheRest = fit({ ...settings, visibleDetails: dropped });
    const isHidingUseful = withoutTheRest.step.dropped.length < dropped.length;
    warnings.push({
      code: 'details-dropped',
      details: dropped,
      suggestions: [
        ...listPages(result => result.step.dropped.length, 0),
        ...(isHidingUseful ? (['hide-details'] as const) : []),
      ],
    });
  }
  return warnings;
}

function listNameSizes({ lines }: CardLayout): readonly number[] {
  return lines
    .filter(({ role }) => role === 'name')
    .map(({ style }) => style.size);
}

/** Draws the map as large as the page allows. */
export const layoutMap: LayoutMap = input => {
  const settings = input.page ?? input.document.page;
  const fit = createFitter(input);
  const current = fit(settings);
  const { page, step, drawing } = current;
  const { tree, arrangement } = drawing;

  const corner = {
    x: (page.width - arrangement.width) / 2,
    y: (page.height - arrangement.height) / 2,
  };
  const treeBy = {
    x: corner.x + arrangement.tree.x - tree.bounds.x,
    y: corner.y + arrangement.tree.y - tree.bounds.y,
  };
  const blocks = arrangement.blocks.map(block =>
    moveClusterBlock(block, corner)
  );
  const cards = [
    ...tree.cards.map(card => moveCard(card, treeBy)),
    ...blocks.flatMap(block => block.cards),
  ];
  return {
    page,
    bounds: {
      ...corner,
      width: arrangement.width,
      height: arrangement.height,
    },
    smallestNameSize: Math.min(step.nameSize, ...cards.flatMap(listNameSizes)),
    cards,
    connectors: tree.connectors.map(connector => ({
      ...connector,
      segments: connector.segments.map(segment => moveSegment(segment, treeBy)),
    })),
    clusters: blocks.map(({ cluster }) => cluster),
    warnings: listWarnings(current, settings, fit),
  };
};
