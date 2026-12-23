import type { PageSettings } from '@/model';
import { moveCard } from './card';
import { moveClusterBlock } from './cluster';
import { createFitter, type Fit } from './fit';
import { moveSegment } from './geometry';
import type { FitSuggestion, LayoutMap, LayoutWarning } from './types';

/** Whether the first map is easier to read than the second. */
function isBetter(a: Fit, b: Fit): boolean {
  if (a.excess !== b.excess) return a.excess < b.excess;
  if (a.step.dropped.length !== b.step.dropped.length) {
    return a.step.dropped.length < b.step.dropped.length;
  }
  return a.step.nameSize > b.step.nameSize;
}

function hasWarning({ excess, step }: Fit): boolean {
  return excess > 1 || step.dropped.length > 0;
}

function listWarnings(
  current: Fit,
  settings: PageSettings,
  fit: (settings: PageSettings) => Fit
): readonly LayoutWarning[] {
  if (!hasWarning(current)) return [];
  const pageSuggestions: FitSuggestion[] =
    settings.paper === 'a4' ? ['use-a3'] : [];
  if (settings.orientation === 'portrait') {
    const landscape = fit({ ...settings, orientation: 'landscape' });
    // Turning the page is easier than finding larger paper, if it is enough.
    if (!hasWarning(landscape)) pageSuggestions.unshift('use-landscape');
    else if (isBetter(landscape, current))
      pageSuggestions.push('use-landscape');
  }
  const warnings: LayoutWarning[] = [];
  if (current.excess > 1) {
    warnings.push({ code: 'does-not-fit', suggestions: pageSuggestions });
  }
  const { dropped } = current.step;
  if (dropped.length > 0) {
    warnings.push({
      code: 'details-dropped',
      details: dropped,
      // Hiding one of the details still shown makes room for these.
      suggestions: current.hasDetailsLeft
        ? [...pageSuggestions, 'hide-details']
        : pageSuggestions,
    });
  }
  return warnings;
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
  return {
    page,
    bounds: {
      ...corner,
      width: arrangement.width,
      height: arrangement.height,
    },
    smallestNameSize: step.nameSize,
    cards: [
      ...tree.cards.map(card => moveCard(card, treeBy)),
      ...blocks.flatMap(({ cards }) => cards),
    ],
    connectors: tree.connectors.map(connector => ({
      ...connector,
      segments: connector.segments.map(segment => moveSegment(segment, treeBy)),
    })),
    clusters: blocks.map(({ cluster }) => cluster),
    warnings: listWarnings(current, settings, fit),
  };
};
