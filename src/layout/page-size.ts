import type { Orientation, Paper } from '@/model';
import type { LayoutResult, Page } from './types';

export const POINTS_PER_MM = 72 / 25.4;
export const MIN_NAME_SIZE = 7;

const MARGIN_MM = 10;
const PORTRAIT_SIZE_MM = {
  a4: { width: 210, height: 297 },
  a3: { width: 297, height: 420 },
} as const;

/** For the CSS page size and the SVG, which need exact millimetres. */
export function getPageSizeMm(paper: Paper, orientation: Orientation) {
  const { width, height } = PORTRAIT_SIZE_MM[paper];
  return orientation === 'portrait'
    ? { width, height }
    : { width: height, height: width };
}

export function createPage(paper: Paper, orientation: Orientation): Page {
  const { width, height } = getPageSizeMm(paper, orientation);
  return {
    paper,
    orientation,
    width: width * POINTS_PER_MM,
    height: height * POINTS_PER_MM,
    margin: MARGIN_MM * POINTS_PER_MM,
  };
}

export function fitsPage(layout: LayoutResult): boolean {
  return !layout.warnings.some(warning => warning.code === 'does-not-fit');
}
